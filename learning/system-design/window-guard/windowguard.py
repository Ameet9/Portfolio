"""Fixed-window and sliding-window-counter rate limiters over a tiny store interface (INCR / DECR / GET / EXPIRE).

Fixed window: one counter per window. Cheap, but a burst straddling the boundary can get 2x the limit through.
Sliding window counter: keep this window's count and the previous window's, and estimate the trailing-window count as
    estimate = previous * (1 - elapsed_fraction) + current
It assumes the previous window's requests were evenly spread, so it is an approximation (O(1) memory per key).

Atomicity without Lua: INCR first (atomic), decide on the post-increment value, DECR if rejected. Two concurrent requests
can therefore never both slip under the limit, at the price of a rejected request briefly counting (it may cause a
concurrent legitimate request to be rejected).
"""
from __future__ import annotations

import math
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol


class Store(Protocol):
    def incr(self, key: str) -> int: ...
    def decr(self, key: str) -> int: ...
    def get(self, key: str) -> int: ...
    def expire(self, key: str, seconds: int) -> None: ...


class MemoryStore:
    """In-process store with TTLs and an injectable clock (used by the tests)."""

    def __init__(self, clock: Callable[[], float] = time.time) -> None:
        self.clock = clock
        self.data: dict[str, int] = {}
        self.expires: dict[str, float] = {}

    def _purge(self, key: str) -> None:
        if key in self.expires and self.expires[key] <= self.clock():
            self.data.pop(key, None)
            self.expires.pop(key, None)

    def incr(self, key: str) -> int:
        self._purge(key)
        self.data[key] = self.data.get(key, 0) + 1
        return self.data[key]

    def decr(self, key: str) -> int:
        self._purge(key)
        self.data[key] = self.data.get(key, 0) - 1
        return self.data[key]

    def get(self, key: str) -> int:
        self._purge(key)
        return self.data.get(key, 0)

    def expire(self, key: str, seconds: int) -> None:
        if key in self.data:
            self.expires[key] = self.clock() + seconds


class RedisStore:
    """Adapter for redis-py (works against real Redis or MiniRedis)."""

    def __init__(self, client) -> None:
        self.r = client

    def incr(self, key: str) -> int:
        return int(self.r.incr(key))

    def decr(self, key: str) -> int:
        return int(self.r.decr(key))

    def get(self, key: str) -> int:
        v = self.r.get(key)
        return int(v) if v is not None else 0

    def expire(self, key: str, seconds: int) -> None:
        self.r.expire(key, seconds)


@dataclass(frozen=True)
class Decision:
    allowed: bool
    remaining: int
    retry_after: float  # seconds; 0 when allowed


def _validate(limit: int, window: float) -> None:
    if limit < 1:
        raise ValueError("limit must be >= 1")
    if window <= 0:
        raise ValueError("window must be > 0")


class FixedWindowLimiter:
    def __init__(self, store: Store, limit: int, window: float, clock: Callable[[], float] = time.time, prefix: str = "fw") -> None:
        _validate(limit, window)
        self.store, self.limit, self.window, self.clock, self.prefix = store, limit, window, clock, prefix

    def check(self, client: str) -> Decision:
        now = self.clock()
        idx = math.floor(now / self.window)
        key = f"{self.prefix}:{client}:{idx}"
        n = self.store.incr(key)
        if n == 1:
            self.store.expire(key, math.ceil(self.window) + 1)
        if n > self.limit:
            self.store.decr(key)
            return Decision(False, 0, (idx + 1) * self.window - now)
        return Decision(True, self.limit - n, 0.0)


class SlidingWindowCounter:
    def __init__(self, store: Store, limit: int, window: float, clock: Callable[[], float] = time.time, prefix: str = "sw") -> None:
        _validate(limit, window)
        self.store, self.limit, self.window, self.clock, self.prefix = store, limit, window, clock, prefix

    def estimate(self, client: str, now: float | None = None) -> float:
        now = self.clock() if now is None else now
        idx = math.floor(now / self.window)
        frac = (now - idx * self.window) / self.window
        prev = self.store.get(f"{self.prefix}:{client}:{idx - 1}")
        cur = self.store.get(f"{self.prefix}:{client}:{idx}")
        return prev * (1 - frac) + cur

    def check(self, client: str) -> Decision:
        now = self.clock()
        idx = math.floor(now / self.window)
        frac = (now - idx * self.window) / self.window
        cur_key = f"{self.prefix}:{client}:{idx}"
        prev = self.store.get(f"{self.prefix}:{client}:{idx - 1}")
        cur = self.store.incr(cur_key)
        if cur == 1:
            self.store.expire(cur_key, math.ceil(2 * self.window) + 1)  # must outlive the next window, which reads it as "previous"
        est = prev * (1 - frac) + cur
        if est > self.limit:
            self.store.decr(cur_key)
            return Decision(False, 0, self._retry_after(prev, cur - 1, frac, idx, now))
        return Decision(True, max(0, math.floor(self.limit - est)), 0.0)

    def _retry_after(self, prev: int, cur: int, frac: float, idx: int, now: float) -> float:
        """Earliest time at which one more request would fit, assuming nothing else arrives."""
        boundary = (idx + 1) * self.window - now
        if prev > 0:
            # need prev*(1-f') + cur + 1 <= limit  ->  f' >= 1 - (limit - cur - 1) / prev
            need = 1 - (self.limit - cur - 1) / prev
            if need <= 1:
                wait = (max(need, frac) - frac) * self.window
                return min(wait, boundary) if wait > 0 else 1e-9
        return boundary  # blocked by this window's own count: wait for the next window


def client_key(headers: dict[str, str], peer: str | None) -> str:
    """Identify the caller: an explicit header if present (validated), else the peer address."""
    cid = headers.get("x-client-id", "").strip()
    if cid and len(cid) <= 64 and all(c.isalnum() or c in "-_." for c in cid):
        return cid
    return peer or "unknown"
