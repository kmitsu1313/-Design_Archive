from http.client import HTTPConnection
import json
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "leap-portal-bridge"))
import server


class CloudflareBridgeTests(unittest.TestCase):
    def setUp(self):
        self.http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True).start()
        self.addCleanup(self.http.server_close)
        self.addCleanup(self.http.shutdown)

    def request(self, route, method="GET", **headers):
        conn = HTTPConnection("127.0.0.1", self.http.server_port, timeout=3)
        self.addCleanup(conn.close)
        conn.request(method, "/__leap/" + route, headers=headers)
        result = conn.getresponse()
        self.addCleanup(result.close)
        return result

    def test_cloudflare_only_receives_status_and_pose(self):
        device = dict(server.STATE["device"], connected=True, tracking=True, present=True)
        frame = dict(server.STATE["frame"], sampled_at=time.time(),
                     hands=[{"id": 7, "fingers": [[1, 2, 3]]}])
        with patch.dict(server.STATE, device=device, frame=frame):
            status = self.request("status", Origin=server.UPSTREAM)
            self.assertEqual(status.getheader("Access-Control-Allow-Origin"), server.UPSTREAM)
            self.assertEqual(json.load(status), {
                "service": "design-archive-leap", "version": 1,
                "device": {"connected": True, "tracking": True, "present": True}})
            stream = self.request("stream", Origin=server.UPSTREAM)
            self.assertEqual(stream.getheader("Access-Control-Allow-Origin"), server.UPSTREAM)
            self.assertEqual(json.loads(stream.readline()[6:])["hands"], [{"id": 7}])
            self.assertIn("fingers", json.load(self.request("status"))["frame"]["hands"][0])

    def test_only_exact_origin_and_two_read_routes(self):
        for origin in ("null", "https://preview.design-archive-ab5.pages.dev",
                       server.UPSTREAM + ".example.org", "http://localhost:9999"):
            for route in ("status", "stream"):
                result = self.request(route, Origin=origin)
                self.assertEqual(result.status, 403)
                self.assertIsNone(result.getheader("Access-Control-Allow-Origin"))
        self.assertEqual(self.request("dashboard", Origin=server.UPSTREAM).status, 403)
        self.assertEqual(self.request("telemetry", "POST", Origin=server.UPSTREAM).status, 403)
        self.assertEqual(self.request("status", Host="other.example").status, 403)
        self.assertEqual(self.request("dashboard").status, 200)

    def test_preflight_is_read_only(self):
        headers = {"Origin": server.UPSTREAM, "Access-Control-Request-Method": "GET",
                   "Access-Control-Request-Private-Network": "true"}
        response = self.request("stream", "OPTIONS", **headers)
        self.assertEqual(response.status, 204)
        self.assertEqual(response.getheader("Access-Control-Allow-Private-Network"), "true")
        self.assertEqual(response.getheader("Access-Control-Allow-Origin"), server.UPSTREAM)
        headers["Access-Control-Request-Method"] = "POST"
        self.assertEqual(self.request("stream", "OPTIONS", **headers).status, 403)

    def test_launcher_opens_production_only_after_binding(self):
        with patch.object(server, "ThreadingHTTPServer") as http, patch.object(server, "STOP"), \
                patch.object(server.threading, "Thread"), patch.object(server.webbrowser, "open") as browser, \
                patch("builtins.print"), patch.object(server, "PORT", 8766):
            for options, expected in [
                ([], "https://design-archive-ab5.pages.dev/?leap=1"),
                (["--local"], "http://127.0.0.1:8766/__leap/dashboard"),
                (["--port", "8767"], "http://127.0.0.1:8767/__leap/dashboard"),
            ]:
                with patch.object(sys, "argv", ["server.py", *options]):
                    self.assertEqual(server.main(), 0)
                    browser.assert_called_once_with(expected)
                    browser.reset_mock()
            http.side_effect = OSError("busy")
            with patch.object(sys, "argv", ["server.py"]):
                self.assertEqual(server.main(), 1)
                browser.assert_not_called()
