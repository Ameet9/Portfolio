"""ChangeStream consumer: reads change_log in order, applies to a SEPARATE sink (SQLite) idempotently, and stores its
offset IN THE SINK, in the same transaction as the writes. A crash can therefore never leave 'applied but offset not
saved' or the reverse: effectively-once delivery on top of an at-least-once log.
"""
from __future__ import annotations

import sqlite3
from typing import Callable

import psycopg

SINK_SCHEMA = """
CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT, price_cents INTEGER, deleted INTEGER NOT NULL DEFAULT 0, last_seq INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS offsets (consumer TEXT PRIMARY KEY, seq INTEGER NOT NULL);
"""

# Only events whose writer transaction is older than every still-open transaction are safe to read: a transaction that
# got seq=5 but commits AFTER seq=6 became visible would otherwise be skipped forever by an `seq > offset` cursor.
READ_SQL = """
SELECT seq, op, row_id, payload FROM change_log
WHERE seq > %s AND txid < pg_snapshot_xmin(pg_current_snapshot())::text::bigint
ORDER BY seq LIMIT %s
"""


def open_sink(path: str) -> sqlite3.Connection:
    db = sqlite3.connect(path, isolation_level=None)       # we manage transactions explicitly
    db.executescript(SINK_SCHEMA)
    return db


def apply_event(db: sqlite3.Connection, seq: int, op: str, row_id: int, payload: dict) -> None:
    """Idempotent AND order-safe: an event only wins if its seq is newer than what the row already reflects."""
    if op == "D":                                          # keep a tombstone so a replayed old insert cannot resurrect the row
        db.execute(
            "INSERT INTO products (id, name, price_cents, deleted, last_seq) VALUES (?, NULL, NULL, 1, ?) "
            "ON CONFLICT(id) DO UPDATE SET deleted = 1, name = NULL, price_cents = NULL, last_seq = excluded.last_seq "
            "WHERE excluded.last_seq > products.last_seq", (row_id, seq))
    else:
        db.execute(
            "INSERT INTO products (id, name, price_cents, deleted, last_seq) VALUES (?, ?, ?, 0, ?) "
            "ON CONFLICT(id) DO UPDATE SET name = excluded.name, price_cents = excluded.price_cents, deleted = 0, last_seq = excluded.last_seq "
            "WHERE excluded.last_seq > products.last_seq", (row_id, payload["name"], payload["price_cents"], seq))


class Consumer:
    def __init__(self, src: psycopg.Connection, sink: sqlite3.Connection, name: str = "replica", batch: int = 100,
                 before_commit: Callable[[], None] | None = None):
        if batch < 1:
            raise ValueError("batch must be >= 1")
        self.src, self.sink, self.name, self.batch, self.before_commit = src, sink, name, batch, before_commit

    def offset(self) -> int:
        row = self.sink.execute("SELECT seq FROM offsets WHERE consumer = ?", (self.name,)).fetchone()
        return row[0] if row else 0

    def poll_once(self) -> int:
        """Apply one batch atomically. Returns the number of events applied."""
        with self.src.transaction(), self.src.cursor() as cur:
            cur.execute(READ_SQL, (self.offset(), self.batch))
            events = cur.fetchall()
        if not events:
            return 0
        self.sink.execute("BEGIN")
        try:
            for seq, op, row_id, payload in events:
                apply_event(self.sink, seq, op, row_id, payload)
            self.sink.execute("INSERT INTO offsets (consumer, seq) VALUES (?, ?) ON CONFLICT(consumer) DO UPDATE SET seq = excluded.seq",
                              (self.name, events[-1][0]))
            if self.before_commit:
                self.before_commit()                       # test hook: simulate a crash right before COMMIT
            self.sink.execute("COMMIT")
        except BaseException:
            self.sink.execute("ROLLBACK")
            raise
        return len(events)

    def drain(self) -> int:
        total = 0
        while (n := self.poll_once()):
            total += n
        return total
