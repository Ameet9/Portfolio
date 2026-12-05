"""Shared worker pool. Requests wait in a queue; `workers` of them run at once."""
from __future__ import annotations

import asyncio
from typing import Any, Callable

from bucket import TokenBucket
from fairqueue import FifoQueue, WeightedFairQueue


class RateLimited(Exception):
    """Rejected by the per-tenant token bucket."""


class Scheduler:
    def __init__(
        self,
        policy: str = "wfq",
        workers: int = 2,
        service_s: float = 0.05,
        weights: dict[str, float] | None = None,
        bucket_rate: float | None = None,
        bucket_burst: float = 1_000,
        max_depth_per_tenant: int = 1000,
        max_tenants: int = 10_000,
    ) -> None:
        if policy not in ("fifo", "wfq"):
            raise ValueError("policy must be 'fifo' or 'wfq'")
        self.policy = policy
        self._queue: Any = (
            FifoQueue() if policy == "fifo"
            else WeightedFairQueue(weights, max_depth_per_tenant=max_depth_per_tenant)
        )
        self._workers = workers
        self._service_s = service_s
        self._bucket_rate, self._bucket_burst = bucket_rate, bucket_burst
        self._buckets: dict[str, TokenBucket] = {}
        self._max_tenants = max_tenants
        self._ready = asyncio.Semaphore(0)
        self._tasks: list[asyncio.Task[None]] = []

    def _ensure_workers(self) -> None:
        if not self._tasks:
            self._tasks = [asyncio.create_task(self._worker()) for _ in range(self._workers)]

    async def _worker(self) -> None:
        while True:
            await self._ready.acquire()
            _, future = self._queue.pop()
            await asyncio.sleep(self._service_s)  # the "work"
            if not future.cancelled():
                future.set_result(True)

    def _admit(self, tenant: str) -> None:
        if self._bucket_rate is None:
            return
        bucket = self._buckets.get(tenant)
        if bucket is None:
            if len(self._buckets) >= self._max_tenants:
                raise RateLimited("too many tenants")
            bucket = self._buckets[tenant] = TokenBucket(self._bucket_rate, self._bucket_burst)
        if not bucket.allow():
            raise RateLimited(f"tenant {tenant!r} over its rate")

    async def submit(self, tenant: str) -> None:
        self._admit(tenant)
        self._ensure_workers()
        future: asyncio.Future[bool] = asyncio.get_running_loop().create_future()
        self._queue.push(tenant, future)  # may raise QueueFull
        self._ready.release()
        await future

    async def close(self) -> None:
        for t in self._tasks:
            t.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        self._tasks = []
