"""ZeroDowntime: expand -> migrate -> contract, rehearsed against live traffic (SQLite, real threads).

Schema story: users(id, name)  ->  users(id, full_name)   (a column rename done safely)

App versions (what the deployed code does):
  v1  write name              read name           (before the migration)
  v2  write name+full_name    read name           (after EXPAND; safe next to v1 instances)
  v3  write name+full_name    read full_name      (after BACKFILL)
  v4  write full_name         read full_name      (after reads are proven; safe to CONTRACT = drop `name`)
A `Cluster` has several app instances sharing one database; a rolling deploy upgrades them one at a time, so
different versions serve traffic at the same moment - exactly the situation the pattern exists for.

Note: `name` is declared nullable from the start. v4 inserts rows without it; SQLite cannot relax NOT NULL in place, and on
other databases that relaxation is itself an expand-phase step.
"""
from __future__ import annotations

import random
import sqlite3
import threading
import time
from dataclasses import dataclass, field
from typing import Callable, Optional


# ------------------------------------------------------------------ database
class Db:
    def __init__(self, path: str) -> None:
        self.path = path

    def conn(self) -> sqlite3.Connection:
        c = sqlite3.connect(self.path, timeout=10, isolation_level=None)      # autocommit; each statement is its own transaction
        c.execute("PRAGMA journal_mode=WAL")
        c.execute("PRAGMA busy_timeout=10000")
        return c

    def init_v1(self, rows: int = 0) -> None:
        c = self.conn()
        c.execute("DROP TABLE IF EXISTS users")
        c.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)")
        c.executemany("INSERT INTO users(id, name) VALUES (?, ?)", [(i, f"user-{i}") for i in range(1, rows + 1)])
        c.close()

    def columns(self) -> list[str]:
        c = self.conn()
        try:
            return [r[1] for r in c.execute("PRAGMA table_info(users)")]
        finally:
            c.close()

    def scalar(self, sql: str, params: tuple = ()):
        c = self.conn()
        try:
            return c.execute(sql, params).fetchone()[0]
        finally:
            c.close()


# ------------------------------------------------------------------ app versions
class App:
    """One deployed app instance. `version` decides which SQL it runs. All SQL is parameterised."""
    def __init__(self, db: Db, version: int = 1) -> None:
        self.db, self.version = db, version

    def write(self, uid: int, value: str) -> None:
        c = self.db.conn()
        try:
            if self.version in (1,):
                c.execute("INSERT INTO users(id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name", (uid, value))
            elif self.version in (2, 3):
                c.execute("INSERT INTO users(id, name, full_name) VALUES (?, ?, ?) "
                          "ON CONFLICT(id) DO UPDATE SET name = excluded.name, full_name = excluded.full_name", (uid, value, value))
            else:
                c.execute("INSERT INTO users(id, full_name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET full_name = excluded.full_name", (uid, value))
        finally:
            c.close()

    def read(self, uid: int) -> Optional[str]:
        col = "name" if self.version in (1, 2) else "full_name"
        c = self.db.conn()
        try:
            row = c.execute(f"SELECT {col} FROM users WHERE id = ?", (uid,)).fetchone()     # col is from a fixed 2-value set, not user input
            return row[0] if row else None
        finally:
            c.close()


class Cluster:
    def __init__(self, db: Db, size: int = 3, version: int = 1) -> None:
        self.apps = [App(db, version) for _ in range(size)]
        self._rng = random.Random(0)
        self._lock = threading.Lock()

    def pick(self) -> App:
        with self._lock:
            return self._rng.choice(self.apps)

    def versions(self) -> list[int]:
        return [a.version for a in self.apps]

    def rolling_deploy(self, version: int, pause: float = 0.02) -> None:
        for a in self.apps:                        # one instance at a time: mixed versions serve traffic in between
            a.version = version
            time.sleep(pause)


# ------------------------------------------------------------------ migration steps
def expand(db: Db) -> None:
    c = db.conn(); c.execute("ALTER TABLE users ADD COLUMN full_name TEXT"); c.close()


def backfill(db: Db, batch: int = 500, pause: float = 0.01, on_batch: Optional[Callable[[int], None]] = None) -> int:
    """Copy name -> full_name in small batches. Idempotent and resumable; never overwrites a non-NULL full_name
    (a concurrent v2/v3 write is newer than our copy)."""
    if batch < 1:
        raise ValueError("batch must be >= 1")
    total = 0
    while True:
        c = db.conn()
        try:
            cur = c.execute(
                "UPDATE users SET full_name = name WHERE id IN "
                "(SELECT id FROM users WHERE full_name IS NULL AND name IS NOT NULL LIMIT ?)", (batch,))
            n = cur.rowcount
        finally:
            c.close()
        if n <= 0:
            return total
        total += n
        if on_batch:
            on_batch(n)
        time.sleep(pause)                          # let other transactions in; in production this is also replication-lag control


def unmigrated_rows(db: Db) -> int:
    return db.scalar("SELECT COUNT(*) FROM users WHERE full_name IS NULL AND name IS NOT NULL")


def contract(db: Db) -> None:
    c = db.conn(); c.execute("ALTER TABLE users DROP COLUMN name"); c.close()


# ------------------------------------------------------------------ live traffic
@dataclass
class Sample:
    t: float
    phase: str
    ok: bool
    kind: str            # "write" | "read-after-write"
    error: str = ""


@dataclass
class Traffic:
    """Worker threads that repeatedly WRITE a unique value then READ IT BACK through (possibly different) instances.
    A read that returns something else is a correctness failure even if no exception was raised."""
    cluster: Cluster
    workers: int = 4
    interval: float = 0.02
    id_space: int = 200
    samples: list[Sample] = field(default_factory=list)
    phase: str = "start"
    _stop: threading.Event = field(default_factory=threading.Event)
    _threads: list[threading.Thread] = field(default_factory=list)
    _lock: threading.Lock = field(default_factory=threading.Lock)

    def _record(self, s: Sample) -> None:
        with self._lock:
            self.samples.append(s)

    def _run(self, wid: int) -> None:
        rng = random.Random(wid)
        n = 0
        while not self._stop.is_set():
            uid = 1000 + wid * 1000 + rng.randrange(self.id_space)        # each worker owns its id range: read-your-writes is well defined
            value = f"w{wid}-{n}"; n += 1
            phase = self.phase
            try:
                self.cluster.pick().write(uid, value)
                self._record(Sample(time.time(), phase, True, "write"))
            except Exception as exc:                                       # noqa: BLE001
                self._record(Sample(time.time(), phase, False, "write", f"{type(exc).__name__}: {exc}"))
                time.sleep(self.interval); continue
            try:
                got = self.cluster.pick().read(uid)
                ok = got == value
                self._record(Sample(time.time(), phase, ok, "read-after-write", "" if ok else f"expected {value!r} got {got!r}"))
            except Exception as exc:                                       # noqa: BLE001
                self._record(Sample(time.time(), phase, False, "read-after-write", f"{type(exc).__name__}: {exc}"))
            time.sleep(self.interval)

    def start(self) -> None:
        self._threads = [threading.Thread(target=self._run, args=(i,), daemon=True) for i in range(self.workers)]
        for t in self._threads:
            t.start()

    def stop(self) -> None:
        self._stop.set()
        for t in self._threads:
            t.join(timeout=10)

    def report(self) -> dict[str, dict[str, int]]:
        out: dict[str, dict[str, int]] = {}
        with self._lock:
            for s in self.samples:
                d = out.setdefault(s.phase, {"ok": 0, "failed": 0})
                d["ok" if s.ok else "failed"] += 1
        return out

    def failures(self) -> list[Sample]:
        with self._lock:
            return [s for s in self.samples if not s.ok]


def run_migration(db: Db, cluster: Cluster, traffic: Traffic, batch: int = 100, phase_time: float = 0.2, pause: float = 0.01) -> dict:
    """The safe order. Returns {'report': per-phase counts, 'failures': [...], 'backfilled': n}."""
    def phase(name: str) -> None:
        traffic.phase = name; time.sleep(phase_time)
    phase("0 v1 steady state")
    traffic.phase = "1 expand"; expand(db); time.sleep(phase_time)
    traffic.phase = "2 deploy v2 (dual write)"; cluster.rolling_deploy(2); time.sleep(phase_time)
    traffic.phase = "3 backfill"; moved = backfill(db, batch=batch, pause=pause)
    if unmigrated_rows(db) != 0:                                            # gate: never switch reads with un-copied rows
        raise RuntimeError("backfill incomplete; refusing to switch reads")
    time.sleep(phase_time)
    traffic.phase = "4 deploy v3 (read new)"; cluster.rolling_deploy(3); time.sleep(phase_time)
    traffic.phase = "5 deploy v4 (new only)"; cluster.rolling_deploy(4); time.sleep(phase_time)
    traffic.phase = "6 contract (drop name)"; contract(db); time.sleep(phase_time)
    phase("7 steady state")
    return {"report": traffic.report(), "failures": traffic.failures(), "backfilled": moved}
