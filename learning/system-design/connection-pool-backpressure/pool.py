"""Bounded connection pool with timeout backpressure and optional load shedding.

The "database" is fake (``time.sleep``) so the lesson is purely about a finite
resource (connection slots) meeting unbounded demand.
"""
from __future__ import annotations

import queue
import threading
import time
from dataclasses import dataclass


class PoolExhaustedError(Exception):
    """No connection became free within the acquire timeout."""


class LoadShedError(PoolExhaustedError):
    """Rejected immediately because too many requests were already waiting."""


class ConnectionPool:
    """Fixed set of integer 'connections' handed out via a thread-safe queue.

    - ``acquire_timeout``: max seconds a caller waits (backpressure).
    - ``max_waiters``: if set, callers arriving while this many are already
      waiting are rejected instantly (load shedding).
    """

    def __init__(
        self,
        size: int = 5,
        acquire_timeout: float = 2.0,
        max_waiters: int | None = None,
    ) -> None:
        if size < 1:
            raise ValueError("size must be >= 1")
        if acquire_timeout < 0:
            raise ValueError("acquire_timeout must be >= 0")
        if max_waiters is not None and max_waiters < 0:
            raise ValueError("max_waiters must be >= 0")
        self.size = size
        self.acquire_timeout = acquire_timeout
        self.max_waiters = max_waiters
        self._slots: queue.Queue[int] = queue.Queue(maxsize=size)
        for conn in range(size):
            self._slots.put(conn)
        self._lock = threading.Lock()
        self._waiting = 0

    @property
    def waiting(self) -> int:
        with self._lock:
            return self._waiting

    @property
    def available(self) -> int:
        return self._slots.qsize()

    def acquire(self) -> int:
        with self._lock:
            try:  # fast path: a free slot means no waiting at all
                return self._slots.get_nowait()
            except queue.Empty:
                pass
            if self.max_waiters is not None and self._waiting >= self.max_waiters:
                raise LoadShedError("load shed: wait queue full")
            self._waiting += 1
        try:
            return self._slots.get(timeout=self.acquire_timeout)
        except queue.Empty:
            raise PoolExhaustedError(
                f"no connection free within {self.acquire_timeout}s"
            ) from None
        finally:
            with self._lock:
                self._waiting -= 1

    def release(self, conn: int) -> None:
        self._slots.put_nowait(conn)


def run_query(duration: float = 0.5) -> str:
    time.sleep(duration)
    return "ok"


def query_with_pool(pool: ConnectionPool, duration: float = 0.5) -> str:
    """Acquire a slot, run the query, always release (even on error)."""
    conn = pool.acquire()
    try:
        return run_query(duration)
    finally:
        pool.release(conn)


@dataclass
class Result:
    outcome: str  # "ok" | "timeout" | "shed"
    wait: float
    total: float
