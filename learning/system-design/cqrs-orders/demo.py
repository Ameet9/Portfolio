"""Write an order, read it immediately (stale), then watch the read model catch up.

Run: python demo.py            (uses the real 2 second sync delay)
"""
import tempfile
import time
from pathlib import Path

from fastapi.testclient import TestClient

from app import create_app

BODY = {"customer_id": "ameet", "items": [{"sku": "BOOK-1", "quantity": 2, "unit_price_cents": 1250}]}

with tempfile.TemporaryDirectory() as d:
    app = create_app(str(Path(d, "write_db.sqlite")), str(Path(d, "read_db.sqlite")), sync_delay=2.0)
    with TestClient(app) as c:
        t0 = time.perf_counter()
        oid = c.post("/orders", json=BODY).json()["order_id"]
        print(f"POST /orders -> 202 in {1000 * (time.perf_counter() - t0):.0f} ms  (order {oid[:8]}...)")
        while True:
            r = c.get(f"/orders/{oid}")
            t = time.perf_counter() - t0
            lag = c.get("/ops/projection-lag").json()["pending_events"]
            if r.status_code == 200:
                print(f"t={t:4.2f}s  GET -> 200  total_cents={r.json()['total_cents']}   <- read model caught up")
                break
            print(f"t={t:4.2f}s  GET -> 404  (pending events: {lag})   <- stale / missing")
            time.sleep(0.5)
