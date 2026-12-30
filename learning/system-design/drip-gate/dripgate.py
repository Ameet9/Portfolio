"""DripGate: a leaky-bucket traffic SHAPER (bounded FIFO + a fixed-rate consumer), plus a token bucket for comparison.

Leaky bucket: requests pour in at any speed, the bucket (queue) holds at most `capacity`, and a single worker lets one
request out every 1/leak_rate seconds. Overflow is rejected. The OUTPUT is smooth no matter how bursty the input is.
Token bucket: allows bursts up to `capacity` immediately, then limits the average rate. The OUTPUT can be bursty.
"""
from __future__ import annotations

import asyncio
import statistics
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

MIN_SPACING = 0.9      # fraction of the interval enforced between two drips even after a late wake-up (coarse OS timers)


@dataclass
class Metrics:
    accepted: int = 0
    rejected: int = 0
    processed: int = 0
    out_times: list[float] = field(default_factory=list)       # monotonic timestamps of each drip

    def intervals(self) -> list[float]:
        return [b - a for a, b in zip(self.out_times, self.out_times[1:])]

    def summary(self) -> dict[str, float]:
        iv = self.intervals()
        return {
            "accepted": self.accepted, "rejected": self.rejected, "processed": self.processed,
            "mean_interval": statistics.fmean(iv) if iv else 0.0,
            "stdev_interval": statistics.pstdev(iv) if len(iv) > 1 else 0.0,
            "max_interval": max(iv) if iv else 0.0,
        }


class LeakyBucket:
    def __init__(self, capacity: int, leak_rate: float, handler: Callable[[Any], Awaitable[None] | None] | None = None,
                 clock: Callable[[], float] = time.monotonic):
        if capacity < 1 or leak_rate <= 0 or leak_rate > 10_000:
            raise ValueError("capacity must be >= 1 and 0 < leak_rate <= 10000")
        self.capacity, self.interval = capacity, 1.0 / leak_rate
        self.queue: deque[Any] = deque()                        # manual bound: overflow logic is explicit, not a library default
        self.handler, self.clock = handler, clock
        self.metrics = Metrics()
        self._task: asyncio.Task | None = None

    def offer(self, item: Any) -> bool:
        """Non-blocking enqueue. False = bucket full (caller should answer 429)."""
        if len(self.queue) >= self.capacity:
            self.metrics.rejected += 1
            return False
        self.queue.append(item)
        self.metrics.accepted += 1
        return True

    @property
    def depth(self) -> int:
        return len(self.queue)

    def retry_after(self) -> float:
        """Seconds until one slot frees up (the next drip)."""
        return self.interval

    async def _run(self) -> None:
        next_tick = self.clock()
        last_out: float | None = None
        while True:
            next_tick += self.interval                          # fixed grid, so processing time does not accumulate as drift
            if last_out is not None:
                next_tick = max(next_tick, last_out + MIN_SPACING * self.interval)   # never closer than 90% of an interval to the previous drip,
            delay = next_tick - self.clock()                           # even after a late wake-up: a shaper must not 'catch up' in a burst
            if delay > 0:
                await asyncio.sleep(delay)
            if not self.queue:
                continue
            item = self.queue.popleft()
            last_out = self.clock()
            self.metrics.out_times.append(last_out)
            try:
                if self.handler:
                    r = self.handler(item)
                    if asyncio.iscoroutine(r):
                        await r
            except Exception:                                   # one bad item must not kill the leak loop
                pass
            self.metrics.processed += 1

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._task = asyncio.get_running_loop().create_task(self._run())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None


class TokenBucket:
    """Classic token bucket with an injectable clock (deterministic in tests)."""
    def __init__(self, capacity: int, refill_rate: float, clock: Callable[[], float] = time.monotonic):
        if capacity < 1 or refill_rate <= 0:
            raise ValueError("capacity must be >= 1 and refill_rate > 0")
        self.capacity, self.rate, self.clock = capacity, refill_rate, clock
        self.tokens, self.last = float(capacity), clock()

    def allow(self) -> bool:
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False
