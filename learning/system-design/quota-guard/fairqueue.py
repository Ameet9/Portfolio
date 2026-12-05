"""Queues for the shared worker pool: plain FIFO vs weighted fair queuing.

Weighted fair queuing (self-clocked, SCFQ flavour):
  * each tenant has a weight; a request's virtual finish time is
        start  = max(V, last_finish[tenant])
        finish = start + cost / weight
    where V is the finish tag of the request currently being served ("virtual now").
  * the server always dequeues the smallest finish tag.
A heavier weight makes finish times grow more slowly, so that tenant is served more often.
`max(V, ...)` stops an idle tenant banking credit and then flooding the server when it returns.
"""
from __future__ import annotations

import heapq
import itertools
from collections import deque
from typing import Generic, Mapping, TypeVar

T = TypeVar("T")


class QueueFull(Exception):
    """A tenant exceeded its queue depth (backpressure instead of unbounded memory)."""


class FifoQueue(Generic[T]):
    def __init__(self) -> None:
        self._items: deque[tuple[str, T]] = deque()

    def push(self, tenant: str, item: T, cost: float = 1.0) -> None:
        self._items.append((tenant, item))

    def pop(self) -> tuple[str, T]:
        return self._items.popleft()

    def __len__(self) -> int:
        return len(self._items)


class WeightedFairQueue(Generic[T]):
    def __init__(
        self,
        weights: Mapping[str, float] | None = None,
        default_weight: float = 1.0,
        max_depth_per_tenant: int = 1000,
    ) -> None:
        self._weights = dict(weights or {})
        self._default = default_weight
        self._max_depth = max_depth_per_tenant
        self._heap: list[tuple[float, int, str, T]] = []
        self._seq = itertools.count()  # FIFO tie-break within equal finish tags
        self._last_finish: dict[str, float] = {}
        self._depth: dict[str, int] = {}
        self._virtual_time = 0.0
        for w in [*self._weights.values(), default_weight]:
            if w <= 0:
                raise ValueError("weights must be positive")

    def weight(self, tenant: str) -> float:
        return self._weights.get(tenant, self._default)

    def push(self, tenant: str, item: T, cost: float = 1.0) -> None:
        if cost <= 0:
            raise ValueError("cost must be positive")
        if self._depth.get(tenant, 0) >= self._max_depth:
            raise QueueFull(f"tenant {tenant!r} has {self._max_depth} requests queued")
        start = max(self._virtual_time, self._last_finish.get(tenant, 0.0))
        finish = start + cost / self.weight(tenant)
        self._last_finish[tenant] = finish
        self._depth[tenant] = self._depth.get(tenant, 0) + 1
        heapq.heappush(self._heap, (finish, next(self._seq), tenant, item))

    def pop(self) -> tuple[str, T]:
        finish, _, tenant, item = heapq.heappop(self._heap)
        self._virtual_time = finish
        self._depth[tenant] -= 1
        if self._depth[tenant] == 0:
            del self._depth[tenant]
            # Forget the tenant once idle and clocks have passed it, bounding memory by active tenants.
            if self._last_finish.get(tenant, 0.0) <= self._virtual_time:
                self._last_finish.pop(tenant, None)
        return tenant, item

    def __len__(self) -> int:
        return len(self._heap)
