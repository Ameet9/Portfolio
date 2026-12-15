"""Event-sourced account ledger. Events are the only source of truth; balance is a fold over them.

Design points:
  * append-only: SQLite triggers reject UPDATE and DELETE on `events` (enforced in the DB, not by convention)
  * ordering is a per-account sequence number, NOT the wall-clock timestamp (clocks skew; seq can't)
  * UNIQUE(account_id, seq) + BEGIN IMMEDIATE: two concurrent withdrawals can't both pass the balance check
  * UNIQUE(event_id): a retried command with the same id is a no-op that returns the original event
  * snapshots are a disposable cache of a fold, never authoritative
"""
from __future__ import annotations

import functools
import sqlite3
import threading
import time
import uuid
from dataclasses import dataclass
from typing import Iterable, Optional

DEPOSITED, WITHDRAWN = "Deposited", "Withdrawn"
SNAPSHOT_EVERY = 50

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
  event_id   TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  seq        INTEGER NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('Deposited','Withdrawn')),
  amount     INTEGER NOT NULL CHECK (amount > 0),         -- integer cents
  timestamp  REAL NOT NULL,
  UNIQUE (account_id, seq));
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events
  BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events
  BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
CREATE TABLE IF NOT EXISTS snapshots (
  account_id TEXT NOT NULL, seq INTEGER NOT NULL, balance INTEGER NOT NULL,
  PRIMARY KEY (account_id, seq));
"""


def _locked(fn):
    """One connection may be shared by threads (e.g. FastAPI's pool); serialise access to it.
    Cross-PROCESS safety still comes from SQLite's write lock (BEGIN IMMEDIATE)."""
    @functools.wraps(fn)
    def wrapper(self, *a, **kw):
        with self._lock:
            return fn(self, *a, **kw)
    return wrapper


class InsufficientFunds(Exception):
    pass


@dataclass(frozen=True)
class Event:
    event_id: str
    account_id: str
    seq: int
    event_type: str
    amount: int
    timestamp: float

    @property
    def delta(self) -> int:
        return self.amount if self.event_type == DEPOSITED else -self.amount


def apply(balance: int, event: Event) -> int:
    """The fold step: state' = apply(state, event)."""
    return balance + event.delta


def _row(r: tuple) -> Event:
    return Event(*r)


class Ledger:
    def __init__(self, path: str = ":memory:", snapshot_every: int = SNAPSHOT_EVERY) -> None:
        self.db = sqlite3.connect(path, isolation_level=None, timeout=10, check_same_thread=False)   # explicit transactions
        self._lock = threading.RLock()
        self.db.executescript(SCHEMA)
        self.snapshot_every = snapshot_every
        self.events_replayed = 0         # instrumentation: how many events the last balance() folded

    # ---- commands -------------------------------------------------------------------------
    def deposit(self, account_id: str, amount: int, event_id: Optional[str] = None) -> Event:
        return self._append(account_id, DEPOSITED, amount, event_id, enforce=False)

    def withdraw(self, account_id: str, amount: int, event_id: Optional[str] = None) -> Event:
        return self._append(account_id, WITHDRAWN, amount, event_id, enforce=True)

    def append_unchecked(self, account_id: str, event_type: str, amount: int) -> Event:
        """Bypasses the overdraft rule. Exists only to simulate a buggy writer in the debugging demo."""
        return self._append(account_id, event_type, amount, None, enforce=False)

    @_locked
    def _append(self, account_id: str, event_type: str, amount: int, event_id: Optional[str], enforce: bool) -> Event:
        if isinstance(amount, bool) or not isinstance(amount, int) or amount <= 0:
            raise ValueError("amount must be a positive integer number of cents")
        if not account_id or not account_id.strip():
            raise ValueError("account_id required")
        event_id = event_id or str(uuid.uuid4())
        self.db.execute("BEGIN IMMEDIATE")          # take the write lock BEFORE reading the balance
        try:
            existing = self.db.execute("SELECT event_id, account_id, seq, event_type, amount, timestamp "
                                       "FROM events WHERE event_id = ?", (event_id,)).fetchone()
            if existing:                             # idempotent retry
                self.db.execute("ROLLBACK")
                ev = _row(existing)
                if (ev.account_id, ev.event_type, ev.amount) != (account_id, event_type, amount):
                    raise ValueError("event_id already used for a different command")
                return ev
            balance, last_seq = self._fold(account_id)
            if enforce and event_type == WITHDRAWN and balance < amount:
                raise InsufficientFunds(f"balance {balance} < withdrawal {amount}")
            ev = Event(event_id, account_id, last_seq + 1, event_type, amount, time.time())
            self.db.execute("INSERT INTO events VALUES (?,?,?,?,?,?)",
                            (ev.event_id, ev.account_id, ev.seq, ev.event_type, ev.amount, ev.timestamp))
            if ev.seq % self.snapshot_every == 0:
                self.db.execute("INSERT OR REPLACE INTO snapshots VALUES (?,?,?)",
                                (account_id, ev.seq, apply(balance, ev)))
            self.db.execute("COMMIT")
            return ev
        except BaseException:
            if self.db.in_transaction:
                self.db.execute("ROLLBACK")
            raise

    # ---- queries (projections) ------------------------------------------------------------
    def _fold(self, account_id: str, upto_seq: Optional[int] = None, use_snapshot: bool = True) -> tuple[int, int]:
        """Return (balance, last_seq) by replaying from the newest usable snapshot."""
        base_bal, base_seq = 0, 0
        if use_snapshot:
            q = "SELECT seq, balance FROM snapshots WHERE account_id = ?"
            args: list = [account_id]
            if upto_seq is not None:
                q += " AND seq <= ?"; args.append(upto_seq)
            snap = self.db.execute(q + " ORDER BY seq DESC LIMIT 1", args).fetchone()
            if snap:
                base_seq, base_bal = snap
        q = ("SELECT event_id, account_id, seq, event_type, amount, timestamp FROM events "
             "WHERE account_id = ? AND seq > ?")
        args = [account_id, base_seq]
        if upto_seq is not None:
            q += " AND seq <= ?"; args.append(upto_seq)
        bal, last, n = base_bal, base_seq, 0
        for r in self.db.execute(q + " ORDER BY seq", args):
            bal = apply(bal, _row(r)); last = r[2]; n += 1
        self.events_replayed = n
        return bal, last

    @_locked
    def balance(self, account_id: str, use_snapshot: bool = True) -> int:
        return self._fold(account_id, use_snapshot=use_snapshot)[0]

    @_locked
    def balance_at(self, account_id: str, seq: int) -> int:
        """Temporal query: the balance as of event #seq."""
        return self._fold(account_id, upto_seq=seq)[0]

    @_locked
    def history(self, account_id: str) -> list[Event]:
        rows = self.db.execute("SELECT event_id, account_id, seq, event_type, amount, timestamp FROM events "
                               "WHERE account_id = ? ORDER BY seq", (account_id,))
        return [_row(r) for r in rows]

    @_locked
    def audit(self, account_id: str) -> list[tuple[Event, int]]:
        """Replay from zero and return every event that leaves the balance negative, with the running balance.
        A mutable `balance` column could tell you THAT it is wrong, never WHICH event made it so."""
        bad, bal = [], 0
        for ev in self.history(account_id):
            bal = apply(bal, ev)
            if bal < 0:
                bad.append((ev, bal))
        return bad

    @_locked
    def verify_snapshots(self, account_id: str) -> bool:
        """Every snapshot must equal a from-scratch fold up to its seq."""
        for seq, bal in self.db.execute("SELECT seq, balance FROM snapshots WHERE account_id = ?", (account_id,)).fetchall():
            if self._fold(account_id, upto_seq=seq, use_snapshot=False)[0] != bal:
                return False
        return True

    @_locked
    def rebuild_snapshots(self, account_id: str) -> None:
        """Snapshots are disposable: drop and recompute (e.g. after fixing replay logic)."""
        self.db.execute("BEGIN IMMEDIATE")
        self.db.execute("DELETE FROM snapshots WHERE account_id = ?", (account_id,))
        bal = 0
        for ev in self.history(account_id):
            bal = apply(bal, ev)
            if ev.seq % self.snapshot_every == 0:
                self.db.execute("INSERT INTO snapshots VALUES (?,?,?)", (account_id, ev.seq, bal))
        self.db.execute("COMMIT")
