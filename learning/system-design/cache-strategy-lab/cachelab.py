"""Cache Strategy Lab: cache-aside vs write-through vs write-behind over a slow DB.

The cache is anything with get/set/delete. `MiniRedis` is an in-process stand-in so the
lab runs anywhere; `redis.Redis(decode_responses=True)` is a drop-in for real Redis.
"""
from __future__ import annotations

import threading
import time
from typing import Optional, Protocol


class Cache(Protocol):
    def get(self, key: str) -> Optional[str]: ...
    def set(self, key: str, value: str) -> object: ...
    def delete(self, key: str) -> object: ...


class MiniRedis:
    """Thread-safe in-memory cache with the subset of the redis-py API we use."""

    def __init__(self) -> None:
        self._data: dict[str, str] = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> Optional[str]:
        with self._lock:
            return self._data.get(key)

    def set(self, key: str, value: str) -> bool:
        with self._lock:
            self._data[key] = value
        return True

    def delete(self, key: str) -> int:
        with self._lock:
            return 1 if self._data.pop(key, None) is not None else 0


class SlowDB:
    """Source of truth with fake disk latency. Counts calls so tests can assert on them."""

    def __init__(self, latency_s: float = 0.3) -> None:
        self.latency_s = latency_s
        self._data: dict[str, str] = {}
        self._lock = threading.Lock()
        self.reads = 0
        self.write_calls = 0  # round trips, a batch counts once

    def get(self, key: str) -> Optional[str]:
        time.sleep(self.latency_s)
        with self._lock:
            self.reads += 1
            return self._data.get(key)

    def set(self, key: str, value: str) -> None:
        self.set_many({key: value})

    def set_many(self, items: dict[str, str]) -> None:
        """One round trip for a whole batch (like a bulk INSERT/UPSERT)."""
        time.sleep(self.latency_s)
        with self._lock:
            self.write_calls += 1
            self._data.update(items)

    def peek(self, key: str) -> Optional[str]:
        """Instant read for assertions and staleness probes; not part of the DB's 'API'."""
        with self._lock:
            return self._data.get(key)


class CacheAside:
    """Read: cache, then DB, then fill. Write: DB first, then DELETE the cache key."""

    name = "cache-aside"

    def __init__(self, db: SlowDB, cache: Cache) -> None:
        self.db, self.cache = db, cache

    def read(self, key: str) -> Optional[str]:
        hit = self.cache.get(key)
        if hit is not None:
            return hit
        value = self.db.get(key)
        if value is not None:
            self.cache.set(key, value)
        return value

    def write(self, key: str, value: str) -> None:
        self.db.set(key, value)      # if this raises, the cache is untouched and still consistent
        self.cache.delete(key)       # delete, don't update: next read repopulates from truth

    def close(self) -> None: ...


class WriteThrough(CacheAside):
    """Write: DB and cache synchronously before returning. Read path is identical."""

    name = "write-through"

    def write(self, key: str, value: str) -> None:
        self.db.set(key, value)      # DB first: a failed DB write must not leave a phantom cache entry
        self.cache.set(key, value)


class WriteBehind(CacheAside):
    """Write: cache now, DB later. A background thread flushes coalesced batches."""

    name = "write-behind"

    def __init__(self, db: SlowDB, cache: Cache, flush_interval_s: float = 1.0) -> None:
        super().__init__(db, cache)
        self.flush_interval_s = flush_interval_s
        self._pending: dict[str, str] = {}   # dict = coalescing: last write per key wins
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def write(self, key: str, value: str) -> None:
        self.cache.set(key, value)
        with self._lock:
            self._pending[key] = value

    def read(self, key: str) -> Optional[str]:
        with self._lock:                      # unflushed data may not be in the DB yet
            if key in self._pending:
                return self._pending[key]
        return super().read(key)

    def pending_count(self) -> int:
        with self._lock:
            return len(self._pending)

    def flush(self) -> int:
        with self._lock:
            batch, self._pending = self._pending, {}
        if batch:
            try:
                self.db.set_many(batch)
            except Exception:
                with self._lock:              # put back, but never clobber a newer write
                    for k, v in batch.items():
                        self._pending.setdefault(k, v)
                raise
        return len(batch)

    def _run(self) -> None:
        while not self._stop.wait(self.flush_interval_s):
            try:
                self.flush()
            except Exception:
                pass                          # retried next tick; a real system would log + alert

    def close(self) -> None:
        """Graceful shutdown drains the queue."""
        self._stop.set()
        self._thread.join()
        self.flush()

    def crash(self) -> int:
        """Simulate kill -9: stop without draining. Returns how many acknowledged writes were lost."""
        self._stop.set()
        self._thread.join()
        with self._lock:
            lost = len(self._pending)
            self._pending = {}
        return lost
