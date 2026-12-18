import ctypes as C
import importlib.util
import json
from pathlib import Path
import sys
import time
import unittest
import tempfile
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "leap-portal-bridge"))
import leapc
spec = importlib.util.spec_from_file_location("trae_server", ROOT / "leap-portal-bridge/server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class TraeBridgeTests(unittest.TestCase):
    def test_native_message_and_timeout_match_current_sdk(self):
        self.assertEqual(C.sizeof(leapc.LEAP_CONNECTION_MESSAGE), 20)
        self.assertEqual(leapc.LEAP_CONNECTION_MESSAGE.device_id.offset, 16)
        self.assertEqual(leapc.RS_TIMEOUT, 0xE2010004)
        reader = leapc.LeapReader.__new__(leapc.LeapReader)
        reader.connection = C.c_void_p(123)
        reader.dll = MagicMock()
        reader.dll.LeapPollConnection.return_value = C.c_int32(leapc.RS_TIMEOUT).value
        self.assertEqual(reader.poll(), (None, None))

    def test_destroy_uses_live_handle_and_close_is_idempotent(self):
        reader = leapc.LeapReader.__new__(leapc.LeapReader)
        reader.connection = C.c_void_p(123)
        reader.dll = MagicMock()
        reader.close()
        self.assertEqual(reader.dll.LeapDestroyConnection.call_args.args[0].value, 123)
        reader.close()
        self.assertEqual(reader.dll.LeapDestroyConnection.call_count, 1)

    def test_empty_hand_frame_stops_immediately(self):
        data = {"device": {"connected": True, "tracking": True, "fps": 120, "error": None},
                "frame": {"id": 3, "timestamp": 4, "hands": [], "age_ms": 1}}
        self.assertEqual(server.stream_packet(data)["hands"], [])
        self.assertTrue(server.stream_packet(data)["trackingActive"])

    def test_stale_frame_does_not_reuse_old_hand(self):
        data = {"device": {"connected": True, "tracking": True, "fps": 120, "error": None},
                "frame": {"id": 3, "timestamp": 4, "hands": [{"id": 1}], "age_ms": 151}}
        result = server.stream_packet(data)
        self.assertFalse(result["trackingActive"])
        self.assertEqual(result["hands"], [])

    def test_snapshot_marks_old_browser_offline(self):
        with patch.dict(server.STATE, {"browser": {"updated_at": time.time()-2}, "frame": {"id":0,"hands":[],"sampled_at":0}}):
            result = server.snapshot()
        self.assertFalse(result["browser"]["online"])
        self.assertFalse(result["device"]["tracking"])

    def test_telemetry_only_keeps_the_expected_fields(self):
        original = server.snapshot()["browser"]
        try:
            server.record_browser({"mode":"sphere","scope":"sphere-only","arbitrary":"drop"})
            self.assertNotIn("arbitrary",server.STATE["browser"])
            self.assertEqual(server.STATE["browser"]["scope"],"sphere-only")
        finally:
            server.STATE["browser"] = original

    def test_telemetry_rejects_nonfinite_values(self):
        with self.assertRaises(ValueError):
            server.record_browser({"yaw":float("nan")})

    def test_native_to_web_conversion_keeps_normal_and_drops_invalid_values(self):
        raw={"id":1,"type":1,"palm":(0,250,0),"normal":(0,-1,0),"pinch":0,"grab":.9}
        result=server.web_hand(raw)
        self.assertEqual(result["palmNormal"],[0,-1,0])
        self.assertEqual(result["grabStrength"],.9)
        self.assertIsNone(server.web_hand(dict(raw,normal=(float("nan"),-1,0))))

    def test_index_finger_extension_survives_native_to_browser_conversion(self):
        hands = (leapc.LEAP_HAND * 1)()
        hands[0].id = 42
        hands[0].palm.normal.y = -1
        hands[0].digits[1].is_extended = 1
        event = leapc.LEAP_TRACKING_EVENT()
        event.nHands = 1
        event.pHands = hands
        saved = leapc.event_hands(event)
        hands[0].digits[1].is_extended = 0
        result = server.web_hand(saved[0])
        self.assertEqual(result["extendedFingers"], [False, True, False, False, False])

    def test_proxy_injects_stream_config_and_bootstrap(self):
        text = "<html><head><title>sphere</title></head><body>gallery</body></html>"
        result = server.inject_bridge(text)
        self.assertIn('window.DRCLeapConfig=',result)
        self.assertIn('/__leap/stream',result)
        self.assertIn('/__leap/bridge.js',result)
        self.assertTrue(result.endswith("<body>gallery</body></html>"))

    def test_dashboard_file_is_available_for_the_default_entry(self):
        text=(ROOT/"leap-portal-bridge/monitor.html").read_text(encoding="utf8")
        self.assertIn("/__leap/status",text)
        self.assertIn("sphere-only",server.STATE["browser"].get("scope","sphere-only"))
        self.assertIn("实时监控",text)

    def test_diagnostic_checkpoint_contains_status_without_hand_bones(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/"status.json"
            server.write_diagnostic(path)
            value=json.loads(path.read_text(encoding="utf8"))
            self.assertIn("browser",value)
            self.assertNotIn("frame",value)
            self.assertNotIn("fingers",json.dumps(value))


if __name__ == "__main__":
    unittest.main()
