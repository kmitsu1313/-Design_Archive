"""LeapC -> local website on 127.0.0.1:8766, with an operator dashboard.

Local repository files are served first. SSE carries palm positions, grip,
finger extension and joints. Missing static assets may use the online source.
Run start.cmd from Windows Explorer or: python server.py
"""

import json
import argparse
import html
import math
import os
from pathlib import Path
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import unquote, urlsplit
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import leapc

UPSTREAM = "https://design-archive-ab5.pages.dev"
DEMO_URL = UPSTREAM + "/?leap=1"
DEMO_ROUTES = ("/__leap/status", "/__leap/stream")
PORT = 8766
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LeapPortalBridge/1.0"

# 如果转球方向和你手的动作相反，把对应的值改成 -1
SIGN_ROLL = 1.0
SIGN_PITCH = 1.0

SMOOTH_ALPHA = 0.28  # 越小越稳、越迟钝
HAND_LOST_SECONDS = 0.35
SITE_CHECK_SECONDS = 20
STREAM_HZ = 60
CACHE_TTL = 45
CACHE_LIMIT = 1024 * 1024

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = Path(HERE).parent.resolve()
STOP = threading.Event()

LOCK = threading.Lock()
STATE = {
    "device": {
        "connected": False,
        "tracking": False,
        "fps": 0.0,
        "hands": 0,
        "present": False,
        "error": None,
    },
    "attitude": {"y": 0.0, "p": 0.0, "r": 0.0},
    "site": {
        "ok": None,
        "status": None,
        "ms": None,
        "bytes": None,
        "checked_at": None,
        "error": None,
    },
    "clients": 0,
    "frame": {"id": 0, "timestamp": 0, "hands": [], "sampled_at": 0, "native_age_ms": 0},
    "browser": {"updated_at": 0, "mode": "unknown", "scope": "sphere-only"},
    "events": [],
}


def snapshot():
    with LOCK:
        result = json.loads(json.dumps(STATE, allow_nan=False))
    age = time.time() - result["frame"]["sampled_at"]
    if age > .15:
        result["device"]["present"] = False
        result["device"]["tracking"] = False
        result["frame"]["hands"] = []
    result["frame"]["age_ms"] = round(age * 1000, 1) if result["frame"]["sampled_at"] else None
    browser = result["browser"]
    browser["online"] = bool(browser.get("updated_at") and time.time() - browser["updated_at"] < 1.5)
    return result


def web_hand(hand):
    values = list(hand["palm"]) + list(hand["normal"]) + [hand["pinch"], hand["grab"]]
    if not all(math.isfinite(value) for value in values):
        return None
    return {"id": hand["id"], "type": "right" if hand["type"] == 1 else "left",
            "palmPosition": list(hand["palm"]), "palmNormal": list(hand["normal"]),
            "pinchStrength": hand["pinch"], "grabStrength": hand["grab"],
            "extendedFingers": list(hand.get("extended", [])),
            "fingers": [points for points in hand.get("fingers", []) if all(math.isfinite(n) for point in points for n in point)]}


def stream_packet(state):
    device, frame = state["device"], state["frame"]
    active = bool(device["connected"] and device["tracking"] and frame.get("age_ms") is not None and frame["age_ms"] <= 150)
    return {"id": frame["id"], "timestamp": frame["timestamp"],
            "hands": frame["hands"] if active else [], "trackingActive": active,
            "fps": device["fps"], "ageMs": frame.get("age_ms"), "error": device.get("error")}


def record_browser(payload):
    keys = {"mode", "visible", "ready", "yaw", "pitch", "zoom", "connection", "simulation", "handPresent", "armed", "gesture", "fps", "message", "error", "lastAction", "scope", "yawRate", "pitchRate", "palm", "velocity", "cursor", "panRate", "candidate", "target", "scrollX", "scrollY"}
    value = {key: payload[key] for key in keys if key in payload}
    json.dumps(value, allow_nan=False)
    value["updated_at"] = time.time()
    with LOCK:
        previous = STATE["browser"]
        if value.get("error") and value.get("error") != previous.get("error"):
            STATE["events"].append({"at": time.time(), "message": str(value["error"])[:180]})
            STATE["events"] = STATE["events"][-20:]
        STATE["browser"] = value


def write_diagnostic(path):
    data = snapshot()
    summary = {"at": time.time(), "device": data["device"], "clients": data["clients"],
               "browser": data["browser"], "site": data["site"], "frame_age_ms": data["frame"].get("age_ms")}
    # Keep only status, never hand joints or camera imagery, in the optional checkpoint.
    path = Path(path).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(summary, ensure_ascii=False, allow_nan=False), encoding="utf8")
    os.replace(temporary, path)


def diagnostic_loop(path):
    while not STOP.is_set():
        try:
            write_diagnostic(path)
        except OSError:
            pass
        STOP.wait(.5)


def pick_hand(hands):
    """两只手同时在画面里时，优先用右手。"""
    for hand in hands:
        if hand["type"] == 1:
            return hand
    return hands[0] if hands else None


def smooth(previous, target):
    if previous is None:
        return target
    delta = (target - previous + 180.0) % 360.0 - 180.0
    return previous + delta * SMOOTH_ALPHA


def device_loop():
    while not STOP.is_set():
        reader = None
        try:
            reader = leapc.LeapReader()
            reader.open()
            smoothed = None
            last_hand_at = 0.0
            while not STOP.is_set():
                event_type, event = reader.poll(100)
                now = time.time()

                if event_type is None:
                    with LOCK:
                        if now - last_hand_at > HAND_LOST_SECONDS:
                            STATE["device"]["present"] = False
                            STATE["device"]["hands"] = 0
                            STATE["frame"]["hands"] = []
                    continue

                if event_type == leapc.EVENT_TRACKING and event is not None:
                    hands = leapc.event_hands(event)
                    raw_hands = [value for hand in hands if (value := web_hand(hand)) is not None]
                    hand = pick_hand([hand for hand in hands if all(math.isfinite(n) for n in list(hand["normal"]) + list(hand["palm"]) + list(hand["direction"]))])
                    with LOCK:
                        STATE["device"]["connected"] = True
                        STATE["device"]["error"] = None
                        STATE["device"]["tracking"] = True
                        STATE["device"]["fps"] = round(float(event.framerate), 1)
                        STATE["device"]["hands"] = len(hands)
                        STATE["device"]["present"] = bool(raw_hands)
                        STATE["frame"] = {"id": int(event.info.frame_id), "timestamp": int(event.info.timestamp),
                            "hands": raw_hands, "sampled_at": now,
                            "native_age_ms": round(max(0, reader.dll.LeapGetNow() - event.info.timestamp) / 1000, 1)}
                    if hand is None:
                        smoothed = None
                        continue

                    yaw, pitch, roll = leapc.attitude_from_palm(
                        hand["normal"], hand["direction"]
                    )
                    if smoothed is None:
                        smoothed = [yaw, pitch, roll]
                    else:
                        smoothed = [
                            smooth(smoothed[0], yaw),
                            smooth(smoothed[1], pitch),
                            smooth(smoothed[2], roll),
                        ]
                    last_hand_at = now
                    with LOCK:
                        STATE["attitude"] = {
                            "y": round(smoothed[0], 2),
                            "p": round(smoothed[1] * SIGN_PITCH, 2),
                            "r": round(smoothed[2] * SIGN_ROLL, 2),
                        }
                        STATE["device"]["present"] = True

                elif event_type == leapc.EVENT_CONNECTION:
                    reader.configure_desktop()
                    with LOCK:
                        STATE["device"]["connected"] = True
                        STATE["device"]["error"] = None
                elif event_type == 0x104:
                    with LOCK:
                        STATE["device"]["present"] = False
                        STATE["device"]["tracking"] = False
                        STATE["frame"]["hands"] = []
                elif event_type == leapc.EVENT_CONNECTION_LOST:
                    raise RuntimeError("追踪服务连接已断开")
        except Exception as error:  # 服务重启、设备拔插都走这里，隔一会儿重连
            with LOCK:
                STATE["device"]["connected"] = False
                STATE["device"]["present"] = False
                STATE["device"]["tracking"] = False
                STATE["device"]["hands"] = 0
                STATE["frame"]["hands"] = []
                STATE["device"]["error"] = str(error)
            STOP.wait(1.5)
        finally:
            if reader is not None:
                reader.close()


def site_loop():
    while not STOP.is_set():
        started = time.time()
        try:
            request = urllib.request.Request(
                UPSTREAM + "/",
                headers={"User-Agent": USER_AGENT, "Cache-Control": "no-cache"},
            )
            with urllib.request.urlopen(request, timeout=12) as response:
                body = response.read()
                status = response.status
            with LOCK:
                STATE["site"] = {
                    "ok": 200 <= status < 400,
                    "status": status,
                    "ms": int((time.time() - started) * 1000),
                    "bytes": len(body),
                    "checked_at": time.time(),
                    "error": None,
                }
        except Exception as error:
            with LOCK:
                STATE["site"] = {
                    "ok": False,
                    "status": None,
                    "ms": None,
                    "bytes": None,
                    "checked_at": time.time(),
                    "error": str(error),
                }
        STOP.wait(SITE_CHECK_SECONDS)


CACHE = {}
CACHE_LOCK = threading.Lock()


def fetch_upstream(path_with_query):
    request = urllib.request.Request(
        UPSTREAM + path_with_query,
        headers={"User-Agent": USER_AGENT, "Accept-Encoding": "identity"},
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        content_type = response.headers.get("Content-Type", "application/octet-stream")
        return response.status, content_type, response.read()


def inject_bridge(html):
    tag = '<script>window.DRCLeapConfig={stream:"/__leap/stream",telemetry:"/__leap/telemetry",autoConnect:true};</script><script src="/__leap/bridge.js" defer></script>'
    lowered = html.lower()
    index = lowered.find("</head>")
    if index == -1:
        index = lowered.find("</body>")
    if index == -1:
        return html + tag
    return html[:index] + tag + html[index:]


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"
    server_version = "LeapPortalBridge"

    def log_message(self, fmt, *args):
        pass

    def allowed_request(self):
        # Only the production page may read the two device endpoints cross-origin.
        host = self.headers.get("Host")
        port = self.server.server_port
        if host not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            return False
        origin = self.headers.get("Origin")
        if origin is None or origin == "http://" + host:
            return True
        return origin == UPSTREAM and self.path in DEMO_ROUTES

    def demo_headers(self):
        if self.headers.get("Origin") == UPSTREAM and self.path in DEMO_ROUTES:
            self.send_header("Access-Control-Allow-Origin", UPSTREAM)
            self.send_header("Vary", "Origin")

    def do_OPTIONS(self):
        if (not self.allowed_request() or self.path not in DEMO_ROUTES
                or self.headers.get("Origin") != UPSTREAM
                or self.headers.get("Access-Control-Request-Method") != "GET"):
            return self.send_error(403)
        self.send_response(204)
        self.demo_headers()
        self.send_header("Access-Control-Allow-Methods", "GET")
        if self.headers.get("Access-Control-Request-Private-Network") == "true":
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def do_GET(self):
        if not self.allowed_request():
            return self.send_error(403)
        route = self.path.split("?")[0]
        if route == "/__leap/stream":
            return self.serve_stream()
        if route == "/__leap/status":
            return self.serve_status()
        if route == "/__leap/bridge.js":
            return self.serve_bridge()
        assets = {"/__leap/dashboard": (Path(HERE) / "monitor.html", "text/html; charset=utf-8"),
                  "/__leap/hand-input.js": (PROJECT / "sphere/hand-input.js", "application/javascript; charset=utf-8"),
                  "/__leap/hand.js": (PROJECT / "sphere/hand.js", "application/javascript; charset=utf-8"),
                  "/__leap/hand.css": (PROJECT / "sphere/hand.css", "text/css; charset=utf-8")}
        if route in assets:
            path, mime = assets[route]
            return self.send_bytes(200, mime, path.read_bytes(), "no-store")
        return self.serve_proxy()

    def do_POST(self):
        if not self.allowed_request():
            return self.send_error(403)
        if self.path != "/__leap/telemetry":
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if size < 2 or size > 8192:
                return self.send_error(413)
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                return self.send_error(400)
            record_browser(payload)
        except (ValueError, TypeError):
            return self.send_error(400)
        return self.send_bytes(200, "application/json", b'{"ok":true}', "no-store")

    def send_bytes(self, status, content_type, body, cache_control):
        self.send_response(status)
        self.demo_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache_control)
        self.end_headers()
        self.wfile.write(body)

    def serve_bridge(self):
        path = os.path.join(HERE, "bridge.js")
        with open(path, "rb") as handle:
            body = handle.read()
        self.send_bytes(200, "application/javascript; charset=utf-8", body, "no-store")

    def serve_status(self):
        data = snapshot()
        if self.headers.get("Origin") == UPSTREAM:
            data = {"service": "design-archive-leap", "version": 1,
                    "device": {key: data["device"][key] for key in ("connected", "tracking", "present")}}
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_bytes(200, "application/json; charset=utf-8", body, "no-store")

    def serve_stream(self):
        self.send_response(200)
        self.demo_headers()
        remote = self.headers.get("Origin") == UPSTREAM
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()

        with LOCK:
            STATE["clients"] += 1
        try:
            while not STOP.is_set():
                state = snapshot()
                payload = stream_packet(state)
                if remote:
                    # The web controls need palm and pose data, not the dashboard skeleton or local paths.
                    payload["error"] = "请检查追踪软件和设备连接" if payload["error"] else None
                    for hand in payload["hands"]:
                        hand.pop("fingers", None)
                self.wfile.write(
                    b"data: " + json.dumps(payload, allow_nan=False).encode("utf-8") + b"\n\n"
                )
                self.wfile.flush()
                STOP.wait(1.0 / STREAM_HZ)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        finally:
            with LOCK:
                STATE["clients"] -= 1

    def serve_proxy(self):
        path = self.path
        now = time.time()

        local = (PROJECT / unquote(urlsplit(path).path).lstrip("/")).resolve()
        if not local.is_relative_to(PROJECT) or any(part.startswith(".") for part in local.relative_to(PROJECT).parts):
            return self.send_error(403)
        if local.is_dir():
            local = local / "index.html"
        if local.is_file():
            import mimetypes
            mime = mimetypes.guess_type(str(local))[0] or "application/octet-stream"
            body = local.read_bytes()
            if mime == "text/html":
                body = inject_bridge(body.decode("utf8")).encode("utf8")
                mime = "text/html; charset=utf-8"
            return self.send_bytes(200, mime, body, "no-store")

        with CACHE_LOCK:
            cached = CACHE.get(path)
            if cached and cached[0] > now:
                status, content_type, body = cached[1], cached[2], cached[3]
                return self.send_bytes(
                    status, content_type, body, "max-age=300"
                )

        try:
            status, content_type, body = fetch_upstream(path)
        except urllib.error.HTTPError as error:
            body = (
                "<!doctype html><meta charset='utf-8'>"
                "<body style='font:14px/1.7 system-ui;padding:40px'>"
                "<h1>%s</h1>"
                "<p>上游站点没有这个路径（%s）。</p>"
                "<p>手势控制页请访问 <a href='http://localhost:%d/'>http://localhost:%d/</a></p>"
                "</body>"
            ) % (path, error.code, PORT, PORT)
            return self.send_bytes(
                404, "text/html; charset=utf-8", body.encode("utf-8"), "no-store"
            )
        except Exception as error:
            message = (
                "<h1>桥接服务取不到页面</h1>"
                "<p>%s</p>"
                "<p>请确认电脑能访问 design-archive-ab5.pages.dev，然后刷新。</p>"
            ) % error
            return self.send_bytes(
                502, "text/html; charset=utf-8", message.encode("utf-8"), "no-store"
            )

        is_html = "text/html" in content_type.lower()
        if is_html:
            text = body.decode("utf-8", "replace")
            body = inject_bridge(text).encode("utf-8")
            content_type = "text/html; charset=utf-8"
            cache_control = "no-store"
        else:
            cache_control = "max-age=300"
            text_like = (
                "text/" in content_type
                or "javascript" in content_type
                or "json" in content_type
                or "svg" in content_type
            )
            if text_like and len(body) < CACHE_LIMIT:
                with CACHE_LOCK:
                    CACHE[path] = (now + CACHE_TTL, status, content_type, body)

        self.send_bytes(status, content_type, body, cache_control)


def main():
    global PORT
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--local", action="store_true", help="Open the local dashboard instead of Cloudflare")
    parser.add_argument("--simulate", action="store_true")
    parser.add_argument("--status-file", help="Optional diagnostic checkpoint; no hand joints or imagery are saved")
    args = parser.parse_args()
    PORT = args.port
    if not args.simulate:
        threading.Thread(target=device_loop, daemon=True).start()
    threading.Thread(target=site_loop, daemon=True).start()

    dashboard = "http://127.0.0.1:%d/__leap/dashboard" % PORT
    url = dashboard if args.local or args.simulate or PORT != 8766 else DEMO_URL
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError as error:
        STOP.set()
        print("无法监听本地端口，服务没有启动：", error)
        print("请在 Windows 文件夹中运行 start.cmd，并保留此窗口查看错误。")
        return 1
    print("Leap 2 → 馆藏手势服务已监听 127.0.0.1:%d" % PORT, flush=True)
    print("  首页   http://127.0.0.1:%d/" % PORT, flush=True)
    print("  状态   http://127.0.0.1:%d/__leap/status" % PORT, flush=True)
    if url == DEMO_URL:
        print("  正式站 " + DEMO_URL, flush=True)
        print("如浏览器询问，请允许正式站访问本地网络。无法连接时请打开下方本地首页。", flush=True)
    print("  监控台 " + dashboard, flush=True)
    print("请保持本窗口打开；按 Ctrl+C 结束。", flush=True)
    if args.status_file:
        threading.Thread(target=diagnostic_loop, args=(args.status_file,), daemon=True).start()
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        STOP.set()
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
