"""Request coalescing (singleflight) with an optional short TTL cache.

Concurrent callers asking for the same key share ONE in-flight call. The work runs in its own task, so a
caller that is cancelled or times out only stops *waiting*; it never kills the shared call for the others.
Errors are delivered to every waiter and are never cached.
"""
from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Any, Awaitable, Callable


@dataclass
class Stats:
    calls: int = 0        # callers that asked for a value
    executions: int = 0   # times the real work ran
    shared: int = 0       # callers that joined an in-flight call
    cache_hits: int = 0


class SingleFlight:
    def __init__(self, ttl: float = 0.0, clock: Callable[[], float] = time.monotonic) -> None:
        if ttl < 0:
            raise ValueError("ttl must be >= 0")
        self.ttl, self.clock = ttl, clock
        self._in_flight: dict[str, asyncio.Task] = {}
        self._cache: dict[str, tuple[float, Any]] = {}
        self.stats = Stats()

    @property
    def in_flight(self) -> int:
        return len(self._in_flight)

    async def do(self, key: str, fn: Callable[[], Awaitable[Any]], timeout: float | None = None) -> Any:
        self.stats.calls += 1
        hit = self._cache.get(key)
        if hit is not None:
            if hit[0] > self.clock():
                self.stats.cache_hits += 1
                return hit[1]
            del self._cache[key]
        task = self._in_flight.get(key)
        if task is None:
            self.stats.executions += 1
            task = asyncio.ensure_future(self._run(key, fn))
            self._in_flight[key] = task
        else:
            self.stats.shared += 1
        # shield: cancelling / timing out THIS waiter must not cancel the shared work
        return await asyncio.wait_for(asyncio.shield(task), timeout)

    async def _run(self, key: str, fn: Callable[[], Awaitable[Any]]) -> Any:
        try:
            value = await fn()
            if self.ttl > 0:
                self._cache[key] = (self.clock() + self.ttl, value)
            return value
        finally:
            self._in_flight.pop(key, None)  # success or failure: the next caller starts fresh
