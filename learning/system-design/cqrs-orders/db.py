"""Two separate SQLite databases: a normalized write model and a denormalized read model.

Each connection is shared across threads (FastAPI threadpool + projector thread), so
callers must hold the lock that goes with it (see `Store`).
"""
from __future__ import annotations

import sqlite3
import threading
from dataclasses import dataclass, field

WRITE_SCHEMA = """
CREATE TABLE IF NOT EXISTS orders (
    id          TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    status      TEXT NOT NULL CHECK (status IN ('PLACED', 'CANCELLED')),
    created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS order_items (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id         TEXT NOT NULL REFERENCES orders(id),
    sku              TEXT NOT NULL,
    quantity         INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
-- Transactional outbox: written in the SAME transaction as the order, so "order saved" and
-- "projection owed" can never disagree. The projector drains it.
CREATE TABLE IF NOT EXISTS outbox (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id     TEXT NOT NULL,
    available_at REAL NOT NULL,          -- epoch seconds; the simulated replication delay
    processed_at REAL,
    attempts     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox(processed_at, available_at);
"""

READ_SCHEMA = """
CREATE TABLE IF NOT EXISTS order_summary (
    order_id    TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    status      TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    item_count  INTEGER NOT NULL,
    total_cents INTEGER NOT NULL,
    items_json  TEXT NOT NULL            -- pre-joined line items: no JOIN at query time
);
CREATE INDEX IF NOT EXISTS idx_summary_customer ON order_summary(customer_id, created_at);
"""


def connect(path: str, schema: str) -> sqlite3.Connection:
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(schema)
    return conn


@dataclass
class Store:
    """A connection plus the lock that serializes access to it."""
    conn: sqlite3.Connection
    lock: threading.RLock = field(default_factory=threading.RLock)

    def close(self) -> None:
        with self.lock:
            self.conn.close()
