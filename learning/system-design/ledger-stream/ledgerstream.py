"""LedgerStream: event sourcing with optimistic concurrency and snapshots (SQLite).

* events are append-only: SQLite triggers ABORT any UPDATE or DELETE, so immutability is enforced by the database;
* UNIQUE(account_id, version) makes optimistic concurrency a DB guarantee, not just an application check;
* balance = replay(events after the latest snapshot) + snapshot; snapshots are derived data, safe to drop and rebuild.
"""
from __future__ import annotations

import sqlite3
import threading
import time
from dataclasses import dataclass

SNAPSHOT_EVERY = 10
MAX_AMOUNT = 10**12                    # minor units (paise); also guards int overflow in other languages
DEPOSITED, WITHDRAWN = "Deposited", "Withdrawn"

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('Deposited','Withdrawn')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  version INTEGER NOT NULL CHECK (version >= 1),
  timestamp REAL NOT NULL,
  UNIQUE (account_id, version)
);
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events are immutable'); END;
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'events are immutable'); END;
CREATE TABLE IF NOT EXISTS snapshots (
  account_id TEXT NOT NULL, version INTEGER NOT NULL, balance INTEGER NOT NULL,
  PRIMARY KEY (account_id, version)
);
"""


class ConcurrencyError(Exception):
    """expected_version did not match the current version (HTTP 409)."""
    def __init__(self, expected: int, actual: int):
        super().__init__(f"expected version {expected}, current is {actual}")
        self.expected, self.actual = expected, actual


class InsufficientFunds(Exception):
    pass


@dataclass(frozen=True)
class Event:
    account_id: str
    event_type: str
    amount: int
    version: int
    timestamp: float


def apply(balance: int, event_type: str, amount: int) -> int:
    return balance + amount if event_type == DEPOSITED else balance - amount


class Ledger:
    def __init__(self, path: str = ":memory:", snapshot_every: int = SNAPSHOT_EVERY):
        if snapshot_every < 1:
            raise ValueError("snapshot_every must be >= 1")
        self.snapshot_every = snapshot_every
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.executescript(SCHEMA)
        self.lock = threading.Lock()                  # one sqlite connection shared by threads; DB constraint is still the arbiter
        self.events_read = 0                          # instrumentation: rows replayed by the last balance()

    # ── write path ───────────────────────────────────────────────────────────
    def current_version(self, account_id: str) -> int:
        row = self.db.execute("SELECT COALESCE(MAX(version), 0) FROM events WHERE account_id = ?", (account_id,)).fetchone()
        return row[0]

    def append(self, account_id: str, event_type: str, amount: int, expected_version: int, now: float | None = None) -> Event:
        if not account_id or len(account_id) > 64:
            raise ValueError("bad account id")
        if event_type not in (DEPOSITED, WITHDRAWN):
            raise ValueError("bad event type")
        if not isinstance(amount, int) or isinstance(amount, bool) or not 0 < amount <= MAX_AMOUNT:
            raise ValueError("amount must be a positive integer (minor units)")
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                actual = self.current_version(account_id)
                if actual != expected_version:
                    raise ConcurrencyError(expected_version, actual)
                if event_type == WITHDRAWN and self._balance_at(account_id, actual, None) < amount:
                    raise InsufficientFunds("insufficient funds")
                ts = time.time() if now is None else now
                version = actual + 1
                self.db.execute("INSERT INTO events (account_id, event_type, amount, version, timestamp) VALUES (?,?,?,?,?)",
                                (account_id, event_type, amount, version, ts))
                if version % self.snapshot_every == 0:
                    bal = self._balance_at(account_id, version, None)
                    self.db.execute("INSERT OR IGNORE INTO snapshots (account_id, version, balance) VALUES (?,?,?)", (account_id, version, bal))
                self.db.execute("COMMIT")
            except BaseException:
                self.db.execute("ROLLBACK")
                raise
        return Event(account_id, event_type, amount, version, ts)

    # ── read path ────────────────────────────────────────────────────────────
    def _balance_at(self, account_id: str, upto_version: int, as_of: float | None, use_snapshot: bool = True) -> int:
        base_v, base_bal = 0, 0
        if use_snapshot and as_of is None:
            row = self.db.execute("SELECT version, balance FROM snapshots WHERE account_id = ? AND version <= ? ORDER BY version DESC LIMIT 1",
                                  (account_id, upto_version)).fetchone()
            if row:
                base_v, base_bal = row
        q = "SELECT event_type, amount FROM events WHERE account_id = ? AND version > ? AND version <= ?"
        args: list = [account_id, base_v, upto_version]
        if as_of is not None:
            q += " AND timestamp <= ?"
            args.append(as_of)
        rows = self.db.execute(q + " ORDER BY version", args).fetchall()
        self.events_read = len(rows)
        bal = base_bal
        for et, amt in rows:
            bal = apply(bal, et, amt)
        return bal

    def balance(self, account_id: str, use_snapshot: bool = True) -> tuple[int, int]:
        v = self.current_version(account_id)
        return self._balance_at(account_id, v, None, use_snapshot), v

    def balance_as_of(self, account_id: str, timestamp: float) -> int:
        """Temporal query: replay only events at or before `timestamp` (ignores snapshots, which are not time-indexed)."""
        return self._balance_at(account_id, 2**62, timestamp)

    def history(self, account_id: str) -> list[Event]:
        rows = self.db.execute("SELECT account_id, event_type, amount, version, timestamp FROM events WHERE account_id = ? ORDER BY version", (account_id,)).fetchall()
        return [Event(*r) for r in rows]

    # ── derived data can be thrown away and rebuilt ──────────────────────────
    def rebuild_snapshots(self) -> int:
        with self.lock:
            self.db.execute("DELETE FROM snapshots")
            n = 0
            for (acct,) in self.db.execute("SELECT DISTINCT account_id FROM events").fetchall():
                bal = 0
                for et, amt, v in self.db.execute("SELECT event_type, amount, version FROM events WHERE account_id = ? ORDER BY version", (acct,)).fetchall():
                    bal = apply(bal, et, amt)
                    if v % self.snapshot_every == 0:
                        self.db.execute("INSERT INTO snapshots VALUES (?,?,?)", (acct, v, bal))
                        n += 1
            return n
