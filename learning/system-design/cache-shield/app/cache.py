"""Cache-aside with single-flight stampede protection (Redis SET NX lock) and TTL jitter."""
from __future__ import annotations

import json
import random
import time
import uuid
from typing import Any, Callable, Protocol

BASE_TTL_S = 60
TTL_JITTER_S = 10
LOCK_TTL_S = 5
POLL_INTERVAL_S = 0.05
WAIT_TIMEOUT_S = 6.0

# Delete the lock only if we still own it (a slow holder must not free someone else's lock).
UNLOCK_LUA = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end"


class KV(Protocol):
    def get(self, key: str) -> Any: ...
    def set(self, key: str, value: str, nx: bool = False, ex: int | None = None) -> Any: ...
    def delete(self, key: str) -> Any: ...
    def eval(self, script: str, numkeys: int, *args: str) -> Any: ...


class ShieldedCache:
    def __init__(self, kv: KV, ttl: int = BASE_TTL_S, jitter: int = TTL_JITTER_S, protect: bool = True,
                 sleep: Callable[[float], None] = time.sleep) -> None:
        self.kv, self.ttl, self.jitter, self.protect, self._sleep = kv, ttl, jitter, protect, sleep

    def _ttl(self) -> int:
        return self.ttl + random.randint(0, self.jitter)

    def _read(self, key: str) -> Any | None:
        raw = self.kv.get(key)
        return None if raw is None else json.loads(raw)

    def _fill(self, key: str, loader: Callable[[], Any]) -> Any:
        value = loader()
        self.kv.set(key, json.dumps(value), ex=self._ttl())
        return value

    def get_or_load(self, key: str, loader: Callable[[], Any]) -> Any:
        hit = self._read(key)
        if hit is not None:
            return hit
        if not self.protect:
            return self._fill(key, loader)

        lock_key, token = f"lock:{key}", uuid.uuid4().hex
        deadline = time.monotonic() + WAIT_TIMEOUT_S
        while True:
            if self.kv.set(lock_key, token, nx=True, ex=LOCK_TTL_S):
                try:
                    # Double-check: a previous holder may have filled the cache just before we got the lock.
                    hit = self._read(key)
                    return hit if hit is not None else self._fill(key, loader)
                finally:
                    self.kv.eval(UNLOCK_LUA, 1, lock_key, token)
            self._sleep(POLL_INTERVAL_S)
            hit = self._read(key)
            if hit is not None:
                return hit
            if time.monotonic() > deadline:
                # Fail open: lock holder is stuck; load directly rather than erroring the request.
                return self._fill(key, loader)

    def invalidate(self, key: str) -> None:
        self.kv.delete(key)
