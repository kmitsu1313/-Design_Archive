"""Local LeapC -> browser bridge and static site server. Python 3.10+, no pip packages.

ABI references (pack=1):
https://docs.ultraleap.com/api-reference/tracking-api/
https://github.com/ultraleap/UnityPlugin/blob/main/Packages/Tracking/Core/Runtime/Plugins/LeapCSharp/LeapC.cs
"""
from __future__ import annotations
import argparse
import base64
import ctypes as C
import hashlib
import json
import math
import os
from pathlib import Path
import select
import socket
import struct
import threading
import time
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse
import webbrowser

ROOT = Path(__file__).resolve().parents[1]


class Packed(C.Structure):
    _pack_ = 1


class Vector(Packed):
    _fields_ = [(axis, C.c_float) for axis in ("x", "y", "z")]


class Quaternion(Packed):
    _fields_ = [(axis, C.c_float) for axis in ("x", "y", "z", "w")]


class Bone(Packed):
    _fields_ = [("prev", Vector), ("next", Vector), ("width", C.c_float), ("rotation", Quaternion)]


class Digit(Packed):
    _fields_ = [("id", C.c_int32), ("bones", Bone * 4), ("extended", C.c_int32)]


class Palm(Packed):
    _fields_ = [("position", Vector), ("stabilized", Vector), ("velocity", Vector),
                ("normal", Vector), ("width", C.c_float), ("direction", Vector), ("orientation", Quaternion)]


class Hand(Packed):
    _fields_ = [("id", C.c_uint32), ("flags", C.c_uint32), ("type", C.c_int32),
                ("confidence", C.c_float), ("visible_time", C.c_uint64),
                ("pinch_distance", C.c_float), ("grab_angle", C.c_float),
                ("pinch", C.c_float), ("grab", C.c_float), ("palm", Palm),
                ("digits", Digit * 5), ("arm", Bone)]


class FrameHeader(Packed):
    _fields_ = [("reserved", C.c_void_p), ("id", C.c_int64), ("timestamp", C.c_int64)]


class TrackingFrame(Packed):
    _fields_ = [("info", FrameHeader), ("tracking_id", C.c_int64), ("count", C.c_uint32),
                ("hands", C.POINTER(Hand)), ("fps", C.c_float)]


class Message(Packed):
    _fields_ = [("size", C.c_uint32), ("type", C.c_int32), ("event", C.c_void_p), ("device_id", C.c_uint32)]


def hand_json(hand):
    position = [float(hand.palm.position.x), float(hand.palm.position.y), float(hand.palm.position.z)]
    values = position + [float(hand.pinch), float(hand.grab)]
    if not all(math.isfinite(value) for value in values):
        return None
    return {"id": int(hand.id), "type": "right" if hand.type == 1 else "left",
            "palmPosition": position, "palmNormal": [float(hand.palm.normal.x), float(hand.palm.normal.y), float(hand.palm.normal.z)],
            "direction": [float(hand.palm.direction.x), float(hand.palm.direction.y), float(hand.palm.direction.z)],
            "pinchStrength": max(0, min(1, float(hand.pinch))),
            "grabStrength": max(0, min(1, float(hand.grab))),
            "extendedFingers": [bool(finger.extended) for finger in hand.digits]}


def find_dll(explicit=None):
    if explicit:
        candidate = Path(explicit).expanduser().resolve()
        if not candidate.is_file():
            raise RuntimeError("The --dll path does not point to LeapC.dll.")
        return candidate
    candidates = []
    for key in ("ProgramFiles", "ProgramFiles(x86)"):
        base = Path(os.environ.get(key, "C:/Program Files"))
        candidates.extend([base / "Ultraleap/LeapSDK/lib/x64/LeapC.dll",
                           base / "Leap Motion/Core Services/LeapC.dll",
                           base / "Ultraleap/Tracking Service/LeapC.dll"])
        vendor = base / "Ultraleap"
        if vendor.is_dir():
            candidates.extend(p for p in vendor.rglob("LeapC.dll") if "x86" not in p.parts and "x64" in p.parts)
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise RuntimeError("LeapC.dll was not found. Install Ultraleap Hyperion, or use --dll PATH.")


class Tracking:
    def __init__(self, simulate=False, dll=None):
        self.stop = threading.Event()
        self.lock = threading.Lock()
        self.frame = {"id": 0, "hands": [], "trackingActive": False, "error": "等待追踪服务"}
        self.updated = 0.0
        self.simulate = simulate
        self.dll_path = dll
        self.worker = None

    def publish(self, frame):
        with self.lock:
            self.frame = frame
            self.updated = time.monotonic()

    def snapshot(self):
        with self.lock:
            frame = dict(self.frame)
            if time.monotonic() - self.updated > .3:
                frame["hands"] = []
                frame["trackingActive"] = False
            return frame

    def start(self):
        if self.simulate:
            self.publish({"id": 0, "hands": [], "trackingActive": False, "error": "模拟桥接 · 未读取设备"})
            return
        if os.name != "nt" or C.sizeof(C.c_void_p) != 8:
            raise RuntimeError("This launcher requires Windows and 64-bit Python.")
        self.dll_path = find_dll(self.dll_path)
        # LeapC is loaded from the installed official runtime, never from a downloaded executable.
        self.library = C.WinDLL(str(self.dll_path))
        signatures = {
            "LeapCreateConnection": ([C.c_void_p, C.POINTER(C.c_void_p)], C.c_uint32),
            "LeapOpenConnection": ([C.c_void_p], C.c_uint32),
            "LeapPollConnection": ([C.c_void_p, C.c_uint32, C.POINTER(Message)], C.c_uint32),
            "LeapSetTrackingMode": ([C.c_void_p, C.c_int32], C.c_uint32),
            "LeapSetPolicyFlags": ([C.c_void_p, C.c_uint64, C.c_uint64], C.c_uint32),
            "LeapCloseConnection": ([C.c_void_p], C.c_uint32),
            "LeapDestroyConnection": ([C.c_void_p], None),
        }
        for name, (args, result) in signatures.items():
            function = getattr(self.library, name)
            function.argtypes, function.restype = args, result
        self.worker = threading.Thread(target=self.run, name="LeapC polling", daemon=True)
        self.worker.start()

    def run(self):
        lib = self.library
        while not self.stop.is_set():
            handle = C.c_void_p()
            try:
                if lib.LeapCreateConnection(None, C.byref(handle)) != 0:
                    raise RuntimeError("Cannot create LeapC connection")
                if lib.LeapOpenConnection(handle) != 0:
                    raise RuntimeError("Cannot open LeapC connection")
                while not self.stop.is_set():
                    message = Message()
                    message.size = C.sizeof(Message)
                    result = lib.LeapPollConnection(handle, 100, C.byref(message))
                    if result == 0xE2010004:  # eLeapRS_Timeout
                        continue
                    if result != 0:
                        raise RuntimeError("LeapPollConnection failed: 0x%08X" % result)
                    if message.type == 1:
                        lib.LeapSetTrackingMode(handle, 0)  # Desktop
                        lib.LeapSetPolicyFlags(handle, 1, 0)  # BackgroundFrames
                        self.publish({"id": 0, "hands": [], "trackingActive": False, "error": "服务已连接，等待设备"})
                    elif message.type == 2:
                        raise RuntimeError("Tracking service disconnected")
                    elif message.type == 0x104:  # DeviceLost
                        self.publish({"id": 0, "hands": [], "trackingActive": False, "error": "设备已断开，请重新连接"})
                    elif message.type == 0x100 and message.event:
                        frame = C.cast(message.event, C.POINTER(TrackingFrame)).contents
                        if frame.count > 2 or (frame.count and not frame.hands):
                            continue
                        hands = [hand_json(frame.hands[i]) for i in range(frame.count)]
                        # Convert to owned Python values before the next poll invalidates native pointers.
                        self.publish({"id": int(frame.info.id), "timestamp": int(frame.info.timestamp),
                                      "hands": [hand for hand in hands if hand], "trackingActive": True})
            except (RuntimeError, OSError) as error:
                self.publish({"id": 0, "hands": [], "trackingActive": False, "error": "请检查 Hyperion 与设备连接"})
                print("Tracking:", error, flush=True)
            finally:
                if handle:
                    lib.LeapCloseConnection(handle)
                    lib.LeapDestroyConnection(handle)
            self.stop.wait(1)


def ws_frame(payload, opcode=1):
    length = len(payload)
    header = bytes([0x80 | opcode])
    if length < 126:
        header += bytes([length])
    elif length <= 65535:
        header += b"\x7e" + struct.pack("!H", length)
    else:
        header += b"\x7f" + struct.pack("!Q", length)
    return header + payload


def take_client_frames(buffer):
    messages = []
    while len(buffer) >= 2:
        opcode, length = buffer[0] & 15, buffer[1] & 127
        if not buffer[0] & 128 or buffer[0] & 112 or not buffer[1] & 128:
            raise ValueError("Unsupported WebSocket frame")
        offset = 2
        if length == 126:
            if len(buffer) < 4:
                break
            length, offset = struct.unpack("!H", buffer[2:4])[0], 4
        elif length == 127:
            raise ValueError("Oversized client frame")
        if length > 4096 or (opcode >= 8 and length > 125):
            raise ValueError("Oversized client frame")
        if len(buffer) < offset + 4 + length:
            break
        mask = buffer[offset:offset + 4]
        offset += 4
        data = bytes(value ^ mask[i % 4] for i, value in enumerate(buffer[offset:offset + length]))
        del buffer[:offset + length]
        messages.append((opcode, data))
    return messages


class BridgeHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass

    def do_GET(self):
        origin = urlparse(self.headers.get("Origin", ""))
        if self.path != "/v6.json" or self.headers.get("Upgrade", "").lower() != "websocket":
            self.send_error(404)
            return
        if origin.hostname not in ("127.0.0.1", "localhost", "::1"):
            self.send_error(403, "Open the local exhibit URL")
            return
        try:
            key = base64.b64decode(self.headers.get("Sec-WebSocket-Key", ""), validate=True)
        except ValueError:
            self.send_error(400)
            return
        if len(key) != 16 or self.headers.get("Sec-WebSocket-Version") != "13":
            self.send_error(400)
            return
        if not self.server.clients.acquire(blocking=False):
            self.send_error(503)
            return
        try:
            accept = base64.b64encode(hashlib.sha1(
                (self.headers["Sec-WebSocket-Key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode("ascii")).digest()).decode("ascii")
            self.send_response(101, "Switching Protocols")
            self.send_header("Upgrade", "websocket")
            self.send_header("Connection", "Upgrade")
            self.send_header("Sec-WebSocket-Accept", accept)
            self.end_headers()
            self.wfile.flush()
            self.connection.settimeout(.5)
            buffer = bytearray()
            while not self.server.tracking.stop.is_set():
                ready, _, _ = select.select([self.connection], [], [], 0)
                if ready:
                    received = self.connection.recv(8192)
                    if not received:
                        break
                    buffer.extend(received)
                    for opcode, payload in take_client_frames(buffer):
                        if opcode == 8:
                            self.connection.sendall(ws_frame(payload, 8))
                            return
                        if opcode == 9:
                            self.connection.sendall(ws_frame(payload, 10))
                payload = json.dumps(self.server.tracking.snapshot(), ensure_ascii=False, allow_nan=False).encode("utf8")
                self.connection.sendall(ws_frame(payload))
                self.server.tracking.stop.wait(1 / 60)
        except (OSError, ValueError):
            pass
        finally:
            self.close_connection = True
            self.server.clients.release()


class SiteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        parts = Path(unquote(urlparse(self.path).path)).parts
        candidate = Path(self.translate_path(self.path)).resolve()
        if any(part.startswith(".") for part in parts) or not candidate.is_relative_to(ROOT):
            self.send_error(403)
            return
        super().do_GET()

    def list_directory(self, _path):
        self.send_error(403)
        return None

    def log_message(self, format, *args):
        if args and str(args[1]).startswith(("4", "5")):
            super().log_message(format, *args)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--simulate", action="store_true", help="Run without hardware; does not generate fake hand data")
    parser.add_argument("--dll", help="Absolute path to the installed 64-bit LeapC.dll")
    parser.add_argument("--http-port", type=int, default=8080)
    parser.add_argument("--ws-port", type=int, default=6437)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    tracking = Tracking(args.simulate, args.dll)
    http = bridge = bridge_thread = None
    try:
        tracking.start()
        bridge = ThreadingHTTPServer(("127.0.0.1", args.ws_port), BridgeHandler)
        bridge.daemon_threads = True
        bridge.tracking = tracking
        bridge.clients = threading.BoundedSemaphore(8)
        http = ThreadingHTTPServer(("127.0.0.1", args.http_port), SiteHandler)
        http.daemon_threads = True
        bridge_thread = threading.Thread(target=bridge.serve_forever, daemon=True)
        bridge_thread.start()
        url = "http://127.0.0.1:%s/?leap=demo" % args.http_port
        print("Design Archive Leap 2:", url, flush=True)
        print("Mode:", "SIMULATION - no hardware data" if args.simulate else "LeapC " + str(tracking.dll_path), flush=True)
        print("Press Ctrl+C to stop.", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        http.serve_forever()
    except (RuntimeError, OSError) as error:
        print("Cannot start:", error, flush=True)
        print("Install Hyperion first. For a no-device preview use: python leap2/server.py --simulate", flush=True)
        return 1
    except KeyboardInterrupt:
        pass
    finally:
        tracking.stop.set()
        if http:
            http.server_close()
        if bridge:
            if bridge_thread and bridge_thread.is_alive():
                bridge.shutdown()
            bridge.server_close()
        if tracking.worker:
            tracking.worker.join(timeout=2)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
