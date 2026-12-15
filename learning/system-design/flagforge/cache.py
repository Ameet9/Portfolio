"""TTL cache in front of the store for the hot path (/evaluate).

* caches misses too, so a flood of unknown keys cannot become a flood of DB reads
* stale-if-error: if the store fails, keep serving the last known value rather than failing every evaluation
* invalidate(): used by the control plane in this process (kill switch, edits)
"""
from __future__ import annotations

import time
from typing import Callable

from evaluator import Flag

_MISS = object()


class FlagCache:
    def __init__(self, loader: Callable[[str], Flag | None], ttl: float = 5.0, clock: Callable[[], float] = time.monotonic,
                 max_entries: int = 10_000) -> None:
        self._load, self.ttl, self._clock, self._max = loader, ttl, clock, max_entries
        self._data: dict[str, tuple[float, Flag | None]] = {}
        self.hits = self.misses = self.stale_served = 0

    def get(self, key: str) -> Flag | None:
        now = self._clock()
        entry = self._data.get(key, _MISS)
        if entry is not _MISS and now - entry[0] < self.ttl:       # type: ignore[index]
            self.hits += 1
            return entry[1]                                         # type: ignore[index]
        self.misses += 1
        try:
            flag = self._load(key)
        except Exception:
            if entry is not _MISS:
                self.stale_served += 1
                return entry[1]                                     # type: ignore[index]
            return None                                             # never seen and store is down: "off" is the safe default
        if len(self._data) >= self._max:
            self._data.pop(next(iter(self._data)))                  # crude bound on memory: evict the oldest insertion
        self._data[key] = (now, flag)
        return flag

    def invalidate(self, key: str | None = None) -> None:
        if key is None:
            self._data.clear()
        else:
            self._data.pop(key, None)
