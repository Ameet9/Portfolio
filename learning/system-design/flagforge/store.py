"""SQLite persistence for flags (control plane). Parameterized queries only."""
from __future__ import annotations

import json
import sqlite3
import threading

from evaluator import Flag

SCHEMA = """
CREATE TABLE IF NOT EXISTS flags (
    key                TEXT PRIMARY KEY,
    enabled            INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
    rollout_percentage INTEGER NOT NULL DEFAULT 0 CHECK (rollout_percentage BETWEEN 0 AND 100),
    user_allowlist     TEXT    NOT NULL DEFAULT '[]',
    killed             INTEGER NOT NULL DEFAULT 0 CHECK (killed IN (0, 1)),
    version            INTEGER NOT NULL DEFAULT 1
);
"""


class FlagExists(Exception): pass
class FlagMissing(Exception): pass


class FlagStore:
    def __init__(self, path: str = ":memory:") -> None:
        self._c = sqlite3.connect(path, check_same_thread=False)
        self._c.row_factory = sqlite3.Row
        self._lock = threading.RLock()
        self._c.executescript(SCHEMA)
        self.reads = 0                                     # how many times the hot path hit the database

    @staticmethod
    def _flag(r: sqlite3.Row) -> Flag:
        return Flag(r["key"], bool(r["enabled"]), r["rollout_percentage"], tuple(json.loads(r["user_allowlist"])),
                    bool(r["killed"]), r["version"])

    def get(self, key: str) -> Flag | None:
        with self._lock:
            self.reads += 1
            r = self._c.execute("SELECT * FROM flags WHERE key = ?", (key,)).fetchone()
        return self._flag(r) if r else None

    def list(self) -> list[Flag]:
        with self._lock:
            return [self._flag(r) for r in self._c.execute("SELECT * FROM flags ORDER BY key")]

    def create(self, key: str, enabled: bool, pct: int, allowlist: list[str]) -> Flag:
        try:
            with self._lock, self._c:
                self._c.execute("INSERT INTO flags (key, enabled, rollout_percentage, user_allowlist) VALUES (?,?,?,?)",
                                (key, int(enabled), pct, json.dumps(allowlist)))
        except sqlite3.IntegrityError:
            raise FlagExists(key)
        return self.get(key)  # type: ignore[return-value]

    def update(self, key: str, **fields) -> Flag:
        cols = {"enabled": lambda v: int(v), "rollout_percentage": int, "user_allowlist": json.dumps, "killed": lambda v: int(v)}
        sets = [(c, cols[c](v)) for c, v in fields.items() if c in cols and v is not None]
        with self._lock, self._c:
            if sets:                                       # column names come from the fixed dict above, never from input
                self._c.execute(f"UPDATE flags SET {', '.join(c + ' = ?' for c, _ in sets)}, version = version + 1 WHERE key = ?",
                                (*[v for _, v in sets], key))
            if self._c.execute("SELECT 1 FROM flags WHERE key = ?", (key,)).fetchone() is None:
                raise FlagMissing(key)
        return self.get(key)  # type: ignore[return-value]
