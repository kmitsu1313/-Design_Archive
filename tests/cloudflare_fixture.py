"""Feed a real loopback SSE bridge from stdin without loading LeapC or opening a browser."""
import json
from pathlib import Path
import sys
import threading
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "leap-portal-bridge"))
import server


def frames():
    while not server.STOP.wait(.016):
        with server.LOCK:
            if server.STATE["device"]["tracking"]:
                frame = server.STATE["frame"]
                frame["id"] += 1
                frame["sampled_at"] = time.time()


with server.ThreadingHTTPServer(("127.0.0.1", 8766), server.Handler) as http:
    threading.Thread(target=http.serve_forever, daemon=True).start()
    threading.Thread(target=frames, daemon=True).start()
    print("ready", flush=True)
    for line in sys.stdin:
        hands = json.loads(line)
        with server.LOCK:
            server.STATE["device"].update(connected=hands is not None, tracking=hands is not None,
                                          present=bool(hands))
            server.STATE["frame"]["hands"] = hands or []
    server.STOP.set()
    http.shutdown()
