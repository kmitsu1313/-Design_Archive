"""Run: python -m unittest discover -s tests -p test_leap_bridge.py"""
import ctypes as C
import importlib.util
from pathlib import Path
import struct
import unittest
from unittest.mock import MagicMock, patch
from contextlib import redirect_stdout
import io

spec = importlib.util.spec_from_file_location("leap_bridge", Path(__file__).parents[1] / "leap2/server.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class BridgeTests(unittest.TestCase):
    def test_native_abi_uses_packed_windows64_offsets(self):
        self.assertEqual(C.sizeof(bridge.Vector), 12)
        self.assertEqual(C.sizeof(bridge.Bone), 44)
        self.assertEqual(C.sizeof(bridge.Digit), 184)
        self.assertEqual(C.sizeof(bridge.Palm), 80)
        self.assertEqual(C.sizeof(bridge.Hand), 1084)
        self.assertEqual(bridge.Hand.palm.offset, 40)
        self.assertEqual(bridge.Hand.digits.offset, 120)
        self.assertEqual(C.sizeof(bridge.TrackingFrame), 48)
        self.assertEqual(bridge.TrackingFrame.hands.offset, 36)
        self.assertEqual(C.sizeof(bridge.Message), 20)

    def test_native_hands_serialize_before_memory_is_reused(self):
        hands = (bridge.Hand * 2)()
        hands[0].id, hands[1].id = 17, 23
        hands[0].type, hands[1].type = 0, 1
        hands[1].palm.position.x = 123.5
        hands[1].pinch, hands[1].grab = .9, .1
        saved = [bridge.hand_json(hand) for hand in hands]
        hands[1].palm.position.x = 900
        self.assertEqual(saved[1]["id"], 23)
        self.assertEqual(saved[1]["type"], "right")
        self.assertEqual(saved[1]["palmPosition"][0], 123.5)

    def test_invalid_native_floats_are_dropped(self):
        hand = bridge.Hand()
        hand.palm.position.x = float("nan")
        self.assertIsNone(bridge.hand_json(hand))

    def test_stale_data_never_keeps_a_previous_hand(self):
        tracking = bridge.Tracking()
        tracking.publish({"hands": [{"id": 1}], "trackingActive": True})
        self.assertEqual(len(tracking.snapshot()["hands"]), 1)
        tracking.updated -= 1
        self.assertEqual(tracking.snapshot()["hands"], [])
        self.assertFalse(tracking.snapshot()["trackingActive"])

    def test_server_frames_encode_short_and_extended_lengths(self):
        for size in (0, 12, 126, 1000, 65536):
            wire = bridge.ws_frame(b"a" * size)
            self.assertEqual(wire[0], 0x81)
            if size < 126:
                self.assertEqual(wire[1], size)
                offset = 2
            elif size <= 65535:
                self.assertEqual(struct.unpack("!H", wire[2:4])[0], size)
                offset = 4
            else:
                self.assertEqual(struct.unpack("!Q", wire[2:10])[0], size)
                offset = 10
            self.assertEqual(wire[offset:], b"a" * size)

    def test_masked_ping_and_close_frames_survive_chunked_delivery(self):
        def client(opcode, payload):
            mask = b"test"
            return bytes([0x80 | opcode, 0x80 | len(payload)]) + mask + bytes(
                byte ^ mask[i % 4] for i, byte in enumerate(payload))
        wire = client(9, b"hello") + client(8, b"")
        buffer = bytearray(wire[:6])
        self.assertEqual(bridge.take_client_frames(buffer), [])
        buffer.extend(wire[6:])
        self.assertEqual(bridge.take_client_frames(buffer), [(9, b"hello"), (8, b"")])
        self.assertEqual(buffer, b"")

    def test_invalid_client_frames_are_rejected(self):
        for wire in (b"\x81\x00", b"\x01\x80test", b"\x81\xff"):
            with self.assertRaises(ValueError):
                bridge.take_client_frames(bytearray(wire))

    def test_explicit_missing_runtime_has_actionable_error(self):
        with self.assertRaisesRegex(RuntimeError, "--dll"):
            bridge.find_dll(Path(__file__).parent / "not-installed-LeapC.dll")

    def test_http_port_collision_closes_unstarted_bridge_without_blocking(self):
        server = MagicMock()
        with patch("sys.argv", ["server.py", "--simulate", "--no-browser"]), \
                patch.object(bridge, "ThreadingHTTPServer", side_effect=[server, OSError("Port in use")]), \
                redirect_stdout(io.StringIO()):
            self.assertEqual(bridge.main(), 1)
        server.shutdown.assert_not_called()
        server.server_close.assert_called_once()

    def test_untrusted_web_origin_is_rejected_before_handshake(self):
        handler = bridge.BridgeHandler.__new__(bridge.BridgeHandler)
        handler.path = "/v6.json"
        handler.headers = {"Upgrade": "websocket", "Origin": "https://example.com"}
        handler.send_error = MagicMock()
        handler.do_GET()
        handler.send_error.assert_called_once_with(403, "Open the local exhibit URL")


if __name__ == "__main__":
    unittest.main()
