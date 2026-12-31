"""EdgeCache: a tiny CDN simulator. Origin (slow) -> edge nodes (TTL cache-aside) -> router (hash(user) % n).

Core is framework-free and deterministic (injectable clock), the FastAPI wrappers live in app.py.

Edge behaviour, per key:
  fresh   (now < expires_at)                          -> HIT, no origin call
  stale   (expires_at <= now < expires_at + swr)      -> serve stale immediately, refresh in the background (stale-while-revalidate)
  absent / too stale                                  -> MISS, fetch from origin
  concurrent MISSes for the same key share ONE origin fetch (request coalescing = thundering-herd protection)
  purge(key)                                          -> drop the entry (next request is a MISS)
"""
from __future__ import annotations

import asyncio
import hashlib
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Optional

Fetch = Callable[[str], Awaitable[Any]]


@dataclass
class Entry:
    data: Any
    expires_at: float


@dataclass
class Stats:
    hits: int = 0
    stale_hits: int = 0
    misses: int = 0
    coalesced: int = 0           # requests that waited on someone else's in-flight fetch
    origin_fetches: int = 0
    purges: int = 0
    latencies: list[float] = field(default_factory=list)

    @property
    def requests(self) -> int:
        return self.hits + self.stale_hits + self.misses + self.coalesced

    @property
    def hit_ratio(self) -> float:
        """Fraction of requests answered without waiting on the origin (fresh + stale hits)."""
        return (self.hits + self.stale_hits) / self.requests if self.requests else 0.0

    @property
    def avg_latency(self) -> float:
        return sum(self.latencies) / len(self.latencies) if self.latencies else 0.0


class EdgeNode:
    def __init__(self, name: str, fetch: Fetch, ttl: float = 30.0, swr: float = 0.0,
                 clock: Callable[[], float] = time.monotonic, max_entries: Optional[int] = None) -> None:
        if ttl <= 0:
            raise ValueError("ttl must be > 0")
        if swr < 0:
            raise ValueError("swr must be >= 0")
        if max_entries is not None and max_entries < 1:
            raise ValueError("max_entries must be >= 1")
        self.name, self._fetch, self.ttl, self.swr, self._clock, self.max_entries = name, fetch, ttl, swr, clock, max_entries
        self._cache: dict[str, Entry] = {}               # insertion-ordered: used as a simple LRU (re-insert on hit)
        self._inflight: dict[str, asyncio.Future] = {}
        self._bg: set[asyncio.Task] = set()
        self._refreshing: set[str] = set()
        self.stats = Stats()

    # ------------------------------------------------------------------ internals
    async def _load(self, key: str) -> Any:
        """The single place that talks to the origin; shared by all waiters for this key."""
        self.stats.origin_fetches += 1
        data = await self._fetch(key)
        self._store(key, data)
        return data

    def _store(self, key: str, data: Any) -> None:
        self._cache.pop(key, None)
        self._cache[key] = Entry(data, self._clock() + self.ttl)
        if self.max_entries is not None:
            while len(self._cache) > self.max_entries:
                self._cache.pop(next(iter(self._cache)))

    async def _shared_load(self, key: str) -> tuple[Any, bool]:
        """Returns (data, i_was_the_leader)."""
        fut = self._inflight.get(key)
        if fut is not None:
            return await asyncio.shield(fut), False
        fut = asyncio.get_running_loop().create_future()
        self._inflight[key] = fut
        try:
            data = await self._load(key)
            fut.set_result(data)
            return data, True
        except BaseException as exc:
            fut.set_exception(exc)
            fut.exception()                               # mark retrieved so un-awaited futures don't warn
            raise
        finally:
            self._inflight.pop(key, None)

    def _refresh_in_background(self, key: str) -> None:
        if key in self._inflight or key in self._refreshing:   # _refreshing covers the gap before the task first runs
            return
        self._refreshing.add(key)

        async def run() -> None:
            try:
                await self._shared_load(key)
            except Exception:                              # noqa: BLE001 - stale copy keeps being served
                pass
            finally:
                self._refreshing.discard(key)
        task = asyncio.get_running_loop().create_task(run())
        self._bg.add(task)
        task.add_done_callback(self._bg.discard)

    # ------------------------------------------------------------------ public API
    async def get(self, key: str) -> tuple[Any, str]:
        """Returns (data, status) where status is HIT | STALE | MISS | COALESCED."""
        t0 = self._clock()
        status, data = await self._get(key)
        self.stats.latencies.append(self._clock() - t0)
        return data, status

    async def _get(self, key: str) -> tuple[str, Any]:
        now = self._clock()
        entry = self._cache.get(key)
        if entry is not None:
            if now < entry.expires_at:
                self._cache[key] = self._cache.pop(key)           # LRU touch
                self.stats.hits += 1
                return "HIT", entry.data
            if now < entry.expires_at + self.swr:
                self.stats.stale_hits += 1
                self._refresh_in_background(key)
                return "STALE", entry.data
        data, leader = await self._shared_load(key)
        if leader:
            self.stats.misses += 1
            return "MISS", data
        self.stats.coalesced += 1
        return "COALESCED", data

    def purge(self, key: str) -> bool:
        existed = self._cache.pop(key, None) is not None
        if existed:
            self.stats.purges += 1
        return existed

    def purge_all(self) -> int:
        n = len(self._cache); self._cache.clear(); self.stats.purges += n
        return n

    def __contains__(self, key: str) -> bool:
        return key in self._cache

    def __len__(self) -> int:
        return len(self._cache)

    async def drain(self) -> None:
        """Wait for background refreshes (used by tests / shutdown)."""
        if self._bg:
            await asyncio.gather(*list(self._bg), return_exceptions=True)


def pick_edge(user_id: str, n: int) -> int:
    """Stable routing: Python's built-in hash() is salted per process, so use a real digest."""
    if n < 1:
        raise ValueError("need at least one edge")
    return int(hashlib.md5(str(user_id).encode()).hexdigest(), 16) % n


class Router:
    def __init__(self, edges: list[EdgeNode]) -> None:
        if not edges:
            raise ValueError("need at least one edge")
        self.edges = edges

    def edge_for(self, user_id: str) -> EdgeNode:
        return self.edges[pick_edge(user_id, len(self.edges))]

    async def get(self, user_id: str, key: str) -> tuple[Any, str, str]:
        e = self.edge_for(user_id)
        data, status = await e.get(key)
        return data, status, e.name

    def purge(self, key: str) -> int:
        """Broadcast purge to every edge (stand-in for pub/sub invalidation). Returns how many edges held the key."""
        return sum(e.purge(key) for e in self.edges)
