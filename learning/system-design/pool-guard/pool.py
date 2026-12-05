"""Bounded connection pool with a wait timeout (backpressure).

Unlike psycopg2's ThreadedConnectionPool, which raises immediately when exhausted, callers
here wait up to `timeout` seconds for a free connection and then fail fast with PoolTimeout.
"""
from __future__ import annotations

import queue
import threading
from contextlib import contextmanager
from typing import Any, Callable, Iterator


class PoolTimeout(Exception):
    """No connection became available within the timeout."""


class ConnectionPool:
    def __init__(self, factory: Callable[[], Any], size: int, timeout: float = 2.0) -> None:
        if size < 1:
            raise ValueError("size must be >= 1")
        self._factory = factory
        self._size = size
        self._timeout = timeout
        self._idle: queue.LifoQueue[Any] = queue.LifoQueue()
        self._created = 0
        self._lock = threading.Lock()

    def _acquire(self) -> Any:
        try:
            return self._idle.get_nowait()
        except queue.Empty:
            pass
        with self._lock:
            can_create = self._created < self._size
            if can_create:
                self._created += 1
        if can_create:
            try:
                return self._factory()
            except Exception:
                with self._lock:
                    self._created -= 1
                raise
        try:
            return self._idle.get(timeout=self._timeout)
        except queue.Empty:
            raise PoolTimeout(f"no connection free after {self._timeout}s (pool size {self._size})") from None

    @contextmanager
    def connection(self) -> Iterator[Any]:
        conn = self._acquire()
        try:
            yield conn
        finally:
            self._idle.put(conn)  # reuse: never closed per request

    def close(self) -> None:
        while True:
            try:
                self._idle.get_nowait().close()
            except queue.Empty:
                return
