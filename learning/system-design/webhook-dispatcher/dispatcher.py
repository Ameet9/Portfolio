"""At-least-once webhook delivery: retries w/ exponential backoff + jitter, DLQ, attempt log."""
from __future__ import annotations

import asyncio
import json
import random
import sqlite3
import time
from dataclasses import dataclass, field
from typing import Awaitable, Callable

import httpx

from signing import sign

Sleep = Callable[[float], Awaitable[None]]


def backoff_delay(attempt: int, base: float, cap: float, rng: random.Random) -> float:
    """Delay after failed attempt number `attempt` (1-based): base*2^(attempt-1) capped, plus 0-1 s jitter."""
    return min(cap, base * 2 ** (attempt - 1)) + rng.uniform(0, 1)


def is_retryable(status: int) -> bool:
    """5xx, 408 and 429 are transient. Other 4xx mean the receiver rejected us; retrying can't help."""
    return status >= 500 or status in (408, 429)


@dataclass
class Result:
    event_id: str
    outcome: str            # delivered | dead_lettered
    attempts: int
    reason: str = ""


SCHEMA = """
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY, event_id TEXT NOT NULL, attempt INTEGER NOT NULL,
  ts REAL NOT NULL, result TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dead_letter_events (
  event_id TEXT PRIMARY KEY, payload TEXT NOT NULL, attempts INTEGER NOT NULL,
  reason TEXT NOT NULL, ts REAL NOT NULL);
"""


class Dispatcher:
    def __init__(self, client: httpx.AsyncClient, url: str, secret: bytes, *, db: str = ":memory:",
                 max_attempts: int = 5, base_delay: float = 1.0, max_delay: float = 30.0,
                 timeout: float = 2.0, sleep: Sleep = asyncio.sleep, rng: random.Random | None = None) -> None:
        self.client, self.url, self.secret = client, url, secret
        self.max_attempts, self.base_delay, self.max_delay, self.timeout = max_attempts, base_delay, max_delay, timeout
        self.sleep, self.rng = sleep, rng or random.Random()
        self.db = sqlite3.connect(db, check_same_thread=False)
        self.db.executescript(SCHEMA)

    def _log(self, event_id: str, attempt: int, result: str) -> None:
        with self.db:
            self.db.execute("INSERT INTO attempts (event_id, attempt, ts, result) VALUES (?,?,?,?)",
                            (event_id, attempt, time.time(), result))

    async def _send(self, event_id: str, body: bytes) -> tuple[bool, bool, str]:
        """-> (ok, retryable, description)"""
        ts = int(time.time())
        headers = {"Content-Type": "application/json", "X-Event-Id": event_id,
                   "X-Timestamp": str(ts), "X-Signature": sign(self.secret, body, ts)}
        try:
            r = await asyncio.wait_for(self.client.post(self.url, content=body, headers=headers), self.timeout)
        except asyncio.TimeoutError:
            return False, True, "timeout"
        except httpx.HTTPError as e:
            return False, True, f"network:{type(e).__name__}"
        if 200 <= r.status_code < 300:
            return True, False, str(r.status_code)
        return False, is_retryable(r.status_code), str(r.status_code)

    async def deliver(self, event_id: str, payload: dict) -> Result:
        body = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
        for attempt in range(1, self.max_attempts + 1):
            ok, retryable, desc = await self._send(event_id, body)
            self._log(event_id, attempt, desc)
            if ok:
                return Result(event_id, "delivered", attempt)
            if not retryable:
                return self._dead_letter(event_id, body, attempt, f"permanent failure {desc}")
            if attempt < self.max_attempts:
                await self.sleep(backoff_delay(attempt, self.base_delay, self.max_delay, self.rng))
        return self._dead_letter(event_id, body, self.max_attempts, f"gave up after {self.max_attempts} attempts ({desc})")

    def _dead_letter(self, event_id: str, body: bytes, attempts: int, reason: str) -> Result:
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO dead_letter_events VALUES (?,?,?,?,?)",
                            (event_id, body.decode(), attempts, reason, time.time()))
        return Result(event_id, "dead_lettered", attempts, reason)

    def dead_letters(self) -> list[dict]:
        rows = self.db.execute("SELECT event_id, payload, attempts, reason FROM dead_letter_events").fetchall()
        return [dict(event_id=r[0], payload=json.loads(r[1]), attempts=r[2], reason=r[3]) for r in rows]

    def attempt_log(self, event_id: str) -> list[tuple[int, str]]:
        return self.db.execute("SELECT attempt, result FROM attempts WHERE event_id = ? ORDER BY id",
                               (event_id,)).fetchall()

    async def replay(self, event_id: str) -> Result:
        """Re-drive a dead letter after the receiver is fixed."""
        row = self.db.execute("SELECT payload FROM dead_letter_events WHERE event_id = ?", (event_id,)).fetchone()
        if not row:
            raise KeyError(event_id)
        with self.db:
            self.db.execute("DELETE FROM dead_letter_events WHERE event_id = ?", (event_id,))
        return await self.deliver(event_id, json.loads(row[0]))
