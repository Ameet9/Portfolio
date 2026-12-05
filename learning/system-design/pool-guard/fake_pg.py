"""In-process stand-in for Postgres: enforces max_connections and models connect cost."""
from __future__ import annotations

import threading
import time


class TooManyConnections(Exception):
    """Mirrors Postgres: FATAL: sorry, too many clients already."""


class FakeServer:
    def __init__(self, max_connections: int = 15, connect_s: float = 0.03, query_s: float = 0.05) -> None:
        self.max_connections = max_connections
        self.connect_s = connect_s
        self.query_s = query_s
        self._open = 0
        self._lock = threading.Lock()
        self.peak_open = 0
        self.total_connects = 0

    @property
    def open_connections(self) -> int:
        return self._open

    def connect(self) -> "FakeConnection":
        with self._lock:
            if self._open >= self.max_connections:
                raise TooManyConnections("sorry, too many clients already")
            self._open += 1
            self.total_connects += 1
            self.peak_open = max(self.peak_open, self._open)
        time.sleep(self.connect_s)  # TCP handshake + auth + backend fork
        return FakeConnection(self)

    def _release(self) -> None:
        with self._lock:
            self._open -= 1


class FakeConnection:
    def __init__(self, server: FakeServer) -> None:
        self._server = server
        self.closed = False

    def query_one(self, _sql: str = "SELECT 1") -> int:
        time.sleep(self._server.query_s)
        return 1

    def close(self) -> None:
        if not self.closed:
            self.closed = True
            self._server._release()
