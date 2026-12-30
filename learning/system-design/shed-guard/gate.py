"""ShedGate: bounded, priority-aware admission control (load shedding) in front of slow work.

Why: with an unbounded queue, Little's Law (L = lambda * W) says that once arrivals outpace service the
queue, and therefore latency, grows without limit; callers time out while you keep working on requests
nobody is waiting for. Here we cap the backlog and reject the excess immediately with a Retry-After hint.

Admission rule (lower priorities are shed EARLIER, so capacity is kept for what matters):
    low    is rejected when total backlog >= 50% of the limit
    normal is rejected when total backlog >= 80%
    high   is rejected only when the backlog is completely full
Service order: high, then normal, then low (FIFO inside a priority).
"""
from __future__ import annotations

import asyncio
import math
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Awaitable, Callable

PRIORITIES = ("high", "normal", "low")
SHED_AT = {"high": 1.0, "normal": 0.8, "low": 0.5}      # fraction of the limit at which each class is shed
_RECENT = 200                                           # samples kept for percentile estimates


class Shed(Exception):
    """The request was not admitted (or expired while waiting). Carries a Retry-After hint in seconds."""

    def __init__(self, reason: str, retry_after: int) -> None:
        super().__init__(reason)
        self.reason = reason
        self.retry_after = retry_after


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    return s[min(len(s) - 1, math.ceil(p * len(s)) - 1)]


@dataclass
class _Item:
    work: Callable[[], Awaitable[object]]
    fut: asyncio.Future
    enqueued: float
    priority: str


@dataclass
class Metrics:
    accepted: dict[str, int] = field(default_factory=lambda: dict.fromkeys(PRIORITIES, 0))
    shed: dict[str, int] = field(default_factory=lambda: dict.fromkeys(PRIORITIES, 0))
    expired: dict[str, int] = field(default_factory=lambda: dict.fromkeys(PRIORITIES, 0))
    completed: int = 0
    failed: int = 0


class AdaptiveLimit:
    """AIMD concurrency/backlog limit: shrink fast when p95 latency exceeds the target, grow slowly otherwise.

    A tiny version of what Netflix's concurrency-limits / Envoy's adaptive concurrency do.
    """

    def __init__(self, start: int, *, floor: int = 2, ceiling: int = 1000, target_p95: float = 1.0,
                 backoff: float = 0.8, window: int = 20) -> None:
        self.limit = start
        self.floor, self.ceiling, self.target, self.backoff, self.window = floor, ceiling, target_p95, backoff, window
        self._samples: list[float] = []

    def record(self, latency: float) -> None:
        self._samples.append(latency)
        if len(self._samples) < self.window:
            return
        p95 = percentile(self._samples, 0.95)
        self._samples.clear()
        if p95 > self.target:
            self.limit = max(self.floor, int(self.limit * self.backoff))
        else:
            self.limit = min(self.ceiling, self.limit + 1)


class ShedGate:
    def __init__(self, *, limit: int = 20, workers: int = 4, max_wait: float = 10.0,
                 adaptive: AdaptiveLimit | None = None, clock: Callable[[], float] = time.monotonic) -> None:
        if limit < 1 or workers < 1 or max_wait <= 0:
            raise ValueError("limit and workers must be >= 1 and max_wait > 0")
        self._limit = limit
        self.workers_n = workers
        self.max_wait = max_wait
        self.adaptive = adaptive
        self.clock = clock
        self._q: dict[str, deque[_Item]] = {p: deque() for p in PRIORITIES}
        self._wakeup = asyncio.Event()
        self._tasks: list[asyncio.Task] = []
        self.metrics = Metrics()
        self._waits: deque[float] = deque(maxlen=_RECENT)
        self._service: deque[float] = deque(maxlen=_RECENT)

    # ---- lifecycle ------------------------------------------------------------------------
    def start(self) -> None:
        self._tasks = [asyncio.create_task(self._worker()) for _ in range(self.workers_n)]

    async def stop(self) -> None:
        for t in self._tasks:
            t.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        for q in self._q.values():                               # nobody is left to serve these
            while q:
                it = q.popleft()
                if not it.fut.done():
                    it.fut.set_exception(Shed("shutting down", 1))

    # ---- admission ------------------------------------------------------------------------
    @property
    def limit(self) -> int:
        return self.adaptive.limit if self.adaptive else self._limit

    def depth(self) -> int:
        return sum(len(q) for q in self._q.values())

    def retry_after(self) -> int:
        """How long until the backlog should have drained: depth * avg service time / workers, at least 1 s."""
        avg = sum(self._service) / len(self._service) if self._service else 1.0
        return max(1, math.ceil(self.depth() * avg / self.workers_n))

    async def submit(self, priority: str, work: Callable[[], Awaitable[object]]) -> object:
        if priority not in SHED_AT:
            raise ValueError(f"priority must be one of {PRIORITIES}")
        if self.depth() >= self.limit * SHED_AT[priority]:       # reject FAST: no waiting, no queueing
            self.metrics.shed[priority] += 1
            raise Shed("overloaded", self.retry_after())
        fut: asyncio.Future = asyncio.get_running_loop().create_future()
        self._q[priority].append(_Item(work, fut, self.clock(), priority))
        self.metrics.accepted[priority] += 1
        self._wakeup.set()
        return await fut

    # ---- workers --------------------------------------------------------------------------
    def _next(self) -> _Item | None:
        for p in PRIORITIES:
            q = self._q[p]
            while q:
                it = q.popleft()
                if it.fut.done():                                # the caller gave up (cancelled): skip
                    continue
                waited = self.clock() - it.enqueued
                if waited > self.max_wait:                       # stale: the client has surely timed out
                    self.metrics.expired[p] += 1
                    it.fut.set_exception(Shed("expired in queue", self.retry_after()))
                    continue
                self._waits.append(waited)
                return it
        return None

    async def _worker(self) -> None:
        while True:
            it = self._next()
            if it is None:
                self._wakeup.clear()
                if self.depth() == 0:
                    await self._wakeup.wait()
                continue
            started = self.clock()
            try:
                result = await it.work()
            except Exception as exc:                             # the downstream failed; not our shedding
                self.metrics.failed += 1
                if not it.fut.done():
                    it.fut.set_exception(exc)
            else:
                self.metrics.completed += 1
                if not it.fut.done():
                    it.fut.set_result(result)
            done = self.clock()
            self._service.append(done - started)
            if self.adaptive:
                self.adaptive.record(done - it.enqueued)         # total latency the caller experienced

    # ---- observability --------------------------------------------------------------------
    def snapshot(self) -> dict:
        waits = list(self._waits)
        return {
            "limit": self.limit,
            "queue_depth": self.depth(),
            "queue_depth_by_priority": {p: len(q) for p, q in self._q.items()},
            "accepted": dict(self.metrics.accepted),
            "shed": dict(self.metrics.shed),
            "expired": dict(self.metrics.expired),
            "completed": self.metrics.completed,
            "failed": self.metrics.failed,
            "avg_queue_wait_s": round(sum(waits) / len(waits), 4) if waits else 0.0,
            "p95_queue_wait_s": round(percentile(waits, 0.95), 4),
        }
