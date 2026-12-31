"""Leaky-bucket traffic *shaper*: requests queue and are released at a constant rate.

Unlike a token-bucket limiter (which allows bursts, rejects excess), a shaper smooths bursts into an even
output stream and only rejects when the queue (bucket) is full. Core is pure and clock-driven so it can be
tested without sleeping; `Shaper` wraps it for asyncio use.
"""
from __future__ import annotations

import asyncio
import math
import time
from collections.abc import Callable

_EPS = 1e-9


class LeakyBucket:
    """Virtual-scheduling leaky bucket. `admit(now)` returns the delay before the request may proceed,
    or None if the queue is full."""

    def __init__(self, rate: float, capacity: int) -> None:
        if not rate > 0:
            raise ValueError("rate must be > 0")
        if capacity < 1:
            raise ValueError("capacity must be >= 1")
        self.interval = 1.0 / rate
        self.capacity = capacity
        self._next_slot = 0.0  # time at which the next admitted request will be released

    def queued(self, now: float) -> int:
        """Requests admitted but not yet released at `now`."""
        backlog = self._next_slot - now
        if backlog <= 0:
            return 0
        return math.ceil(backlog / self.interval - _EPS)  # ceil, tolerant of float noise

    def admit(self, now: float) -> float | None:
        if self.queued(now) >= self.capacity:
            return None
        slot = max(self._next_slot, now)
        self._next_slot = slot + self.interval
        return slot - now


class Shaper:
    def __init__(self, rate: float, capacity: int, clock: Callable[[], float] = time.monotonic,
                 sleep: Callable[[float], "asyncio.Future[None]"] = asyncio.sleep) -> None:
        self._bucket = LeakyBucket(rate, capacity)
        self._clock, self._sleep = clock, sleep
        self.rejected = 0
        self.released = 0

    async def acquire(self) -> bool:
        """Wait for this request's slot. False = bucket full (caller should answer 429/503)."""
        delay = self._bucket.admit(self._clock())
        if delay is None:
            self.rejected += 1
            return False
        if delay > 0:
            await self._sleep(delay)
        self.released += 1
        return True
