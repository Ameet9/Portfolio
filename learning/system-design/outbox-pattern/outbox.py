"""Transactional outbox: write an order and its event atomically, publish later.

Solves the dual-write problem: a DB commit and a broker publish cannot share one
transaction, so the event is stored in the SAME database transaction as the
business row and a separate poller publishes it (at-least-once).
"""
from __future__ import annotations

import json
import sqlite3
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable

PENDING, PUBLISHED, FAILED = "PENDING", "PUBLISHED", "NEEDS_REVIEW"

SCHEMA = """
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outbox_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_outbox_status ON outbox_events (status, created_at);
"""


def connect(path: str = ":memory:") -> sqlite3.Connection:
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_order(conn: sqlite3.Connection, customer: str, amount_cents: int) -> str:
    """Insert the order AND its OrderCreated event in one transaction.

    ``with conn`` commits on success and rolls back on any exception, so either
    both rows exist or neither does.
    """
    if not customer.strip():
        raise ValueError("customer is required")
    if amount_cents <= 0:
        raise ValueError("amount_cents must be positive")
    order_id = str(uuid.uuid4())
    payload = json.dumps({"order_id": order_id, "customer": customer, "amount_cents": amount_cents})
    with conn:
        conn.execute(
            "INSERT INTO orders (id, customer, amount_cents, created_at) VALUES (?, ?, ?, ?)",
            (order_id, customer, amount_cents, _now()),
        )
        conn.execute(
            "INSERT INTO outbox_events (id, event_type, payload, created_at) VALUES (?, ?, ?, ?)",
            (str(uuid.uuid4()), "OrderCreated", payload, _now()),
        )
    return order_id


@dataclass
class Broker:
    """Fake message broker. Delivery is at-least-once: duplicates can occur."""

    messages: list[dict] = field(default_factory=list)
    fail_on: Callable[[dict], bool] = lambda _m: False

    def publish(self, message: dict) -> None:
        if self.fail_on(message):
            raise ConnectionError("broker unavailable")
        self.messages.append(message)


class IdempotentConsumer:
    """Consumer-side dedup by event id, turning at-least-once into effectively-once."""

    def __init__(self) -> None:
        self.seen: set[str] = set()
        self.processed: list[dict] = []

    def handle(self, message: dict) -> bool:
        if message["event_id"] in self.seen:
            return False
        self.seen.add(message["event_id"])
        self.processed.append(message)
        return True


def publish_pending(
    conn: sqlite3.Connection,
    broker: Broker,
    batch_size: int = 100,
    max_retries: int = 3,
) -> dict[str, int]:
    """One poll cycle. Publishes PENDING events, then marks each PUBLISHED.

    If the process dies between ``broker.publish`` and the status update, the
    event stays PENDING and is published again on restart (a duplicate). The
    event id travels with the message so consumers can deduplicate.
    A failing event increments ``retry_count`` and moves to NEEDS_REVIEW once it
    reaches ``max_retries`` so one poison message cannot block the queue.
    """
    stats = {"published": 0, "failed": 0, "needs_review": 0}
    rows = conn.execute(
        "SELECT id, event_type, payload, retry_count FROM outbox_events "
        "WHERE status = ? ORDER BY created_at, rowid LIMIT ?",
        (PENDING, batch_size),
    ).fetchall()
    for row in rows:
        message = {"event_id": row["id"], "type": row["event_type"], "payload": json.loads(row["payload"])}
        try:
            broker.publish(message)
        except Exception as exc:  # noqa: BLE001 - any publish failure is retried
            retries = row["retry_count"] + 1
            status = FAILED if retries >= max_retries else PENDING
            with conn:
                conn.execute(
                    "UPDATE outbox_events SET retry_count = ?, status = ?, last_error = ? WHERE id = ?",
                    (retries, status, str(exc), row["id"]),
                )
            stats["needs_review" if status == FAILED else "failed"] += 1
            continue
        with conn:
            # status guard keeps the update idempotent if another poller got there first
            conn.execute(
                "UPDATE outbox_events SET status = ? WHERE id = ? AND status = ?",
                (PUBLISHED, row["id"], PENDING),
            )
        stats["published"] += 1
    return stats
