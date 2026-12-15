"""Client-side discovery + round-robin load balancing (Eureka style: the CLIENT picks the instance)."""
from __future__ import annotations

import time
from typing import Callable, Protocol

import httpx


class NoInstances(Exception):
    pass


class Transport(Protocol):
    def get(self, url: str, timeout: float) -> dict: ...


class HttpxTransport:
    def get(self, url: str, timeout: float) -> dict:
        r = httpx.get(url, timeout=timeout)
        r.raise_for_status()
        return r.json()


class DiscoveryClient:
    def __init__(self, registry_url: str, service: str, transport: Transport | None = None,
                 refresh_interval: float = 2.0, timeout: float = 1.0,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self._base = registry_url.rstrip("/")
        self._service = service
        self._t = transport or HttpxTransport()
        self._refresh_interval, self._timeout, self._clock = refresh_interval, timeout, clock
        self._instances: list[dict] = []
        self._fetched_at = float("-inf")
        self._next = 0

    def refresh(self) -> list[dict]:
        data = self._t.get(f"{self._base}/discover/{self._service}", self._timeout)
        self._instances = list(data["instances"])
        self._fetched_at = self._clock()
        self._next %= max(1, len(self._instances))
        return self._instances

    def _current(self) -> list[dict]:
        if self._clock() - self._fetched_at >= self._refresh_interval:
            try:
                self.refresh()
            except Exception:
                if not self._instances:             # registry down AND nothing cached: nothing to route to
                    raise NoInstances(f"registry unreachable and no cached instances for {self._service!r}")
                self._fetched_at = self._clock()    # registry down: keep serving the last-known list, retry later
        return self._instances

    def call(self, path: str = "/") -> dict:
        """GET `path` on the next instance in rotation; on failure try the next one, evicting the bad one locally."""
        instances = self._current()
        if not instances:
            raise NoInstances(f"no live instances of {self._service!r}")
        errors = []
        for _ in range(len(instances)):
            inst = instances[self._next % len(instances)]
            self._next = (self._next + 1) % len(instances)
            try:
                return self._t.get(f"http://{inst['host']}:{inst['port']}{path}", self._timeout)
            except Exception as e:
                errors.append(f"{inst['instance_id']}: {type(e).__name__}")
                self._instances = [i for i in self._instances if i is not inst]     # don't retry it until the next refresh
                self._fetched_at = float("-inf")                                    # and re-ask the registry on the next call
        raise NoInstances(f"all instances of {self._service!r} failed ({'; '.join(errors)})")
