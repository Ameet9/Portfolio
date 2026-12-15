"""Projector: turns write-model changes into read-model rows (the 'sync step').

Reads the outbox, rebuilds the denormalized summary for each touched order from the write DB and
upserts it into the read DB. Rebuilding from current state (rather than applying a delta) makes
every step idempotent: replaying a row, or two rows for one order, converges to the same result.
"""
from __future__ import annotations

import json
import threading
import time
from typing import Callable

from db import Store


class Projector:
    def __init__(self, write: Store, read: Store, clock: Callable[[], float] = time.time,
                 batch: int = 100) -> None:
        self._w, self._r, self._clock, self._batch = write, read, clock, batch
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self.on_before_apply: Callable[[str], None] | None = None   # test hook: inject failures

    def drain(self) -> int:
        """Project every outbox row that is due. Returns how many succeeded; failures stay queued."""
        with self._w.lock:
            due = self._w.conn.execute(
                "SELECT id, order_id FROM outbox WHERE processed_at IS NULL AND available_at <= ? "
                "ORDER BY id LIMIT ?", (self._clock(), self._batch)).fetchall()
        done = 0
        for row in due:
            try:
                self._project(row["order_id"])
            except Exception:
                with self._w.lock, self._w.conn:
                    self._w.conn.execute("UPDATE outbox SET attempts = attempts + 1 WHERE id = ?", (row["id"],))
                continue                                            # leave it pending: retried next drain
            with self._w.lock, self._w.conn:
                self._w.conn.execute("UPDATE outbox SET processed_at = ? WHERE id = ?", (self._clock(), row["id"]))
            done += 1
        return done

    def pending(self) -> int:
        with self._w.lock:
            return self._w.conn.execute("SELECT COUNT(*) FROM outbox WHERE processed_at IS NULL").fetchone()[0]

    def _project(self, order_id: str) -> None:
        if self.on_before_apply:
            self.on_before_apply(order_id)
        with self._w.lock:
            order = self._w.conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
            items = self._w.conn.execute(
                "SELECT sku, quantity, unit_price_cents FROM order_items WHERE order_id = ? ORDER BY id",
                (order_id,)).fetchall()
        if order is None:
            return
        lines = [{"sku": i["sku"], "quantity": i["quantity"], "unit_price_cents": i["unit_price_cents"]}
                 for i in items]
        total = sum(l["quantity"] * l["unit_price_cents"] for l in lines)
        with self._r.lock, self._r.conn:
            self._r.conn.execute(
                "INSERT INTO order_summary (order_id, customer_id, status, created_at, item_count, total_cents, items_json) "
                "VALUES (?, ?, ?, ?, ?, ?, ?) "
                "ON CONFLICT(order_id) DO UPDATE SET status = excluded.status, item_count = excluded.item_count, "
                "total_cents = excluded.total_cents, items_json = excluded.items_json",
                (order_id, order["customer_id"], order["status"], order["created_at"],
                 sum(l["quantity"] for l in lines), total, json.dumps(lines)))

    # --- background polling (stands in for a broker consumer) ---
    def start(self, interval: float = 0.1) -> None:
        if self._thread:
            return
        self._stop.clear()
        def loop() -> None:
            while not self._stop.wait(interval):
                self.drain()
        self._thread = threading.Thread(target=loop, name="projector", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)
            self._thread = None
