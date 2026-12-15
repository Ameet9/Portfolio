"""In-memory service registry core (no web code): registration, heartbeats, TTL expiry, discovery.

State: services[name][instance_id] -> Instance, plus index[instance_id] -> name for O(1) heartbeats.
Ephemeral on purpose: if the registry restarts, live instances re-register on their next
heartbeat (they get a 404 and register again), which is how Eureka/Consul agents self-heal.
"""
from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass
from typing import Callable


@dataclass
class Instance:
    id: str
    service: str
    host: str
    port: int
    registered_at: float
    last_heartbeat: float

    @property
    def address(self) -> str:
        return f"{self.host}:{self.port}"


class Registry:
    def __init__(self, ttl: float = 15.0, clock: Callable[[], float] = time.monotonic) -> None:
        if ttl <= 0:
            raise ValueError("ttl must be positive")
        self.ttl = ttl
        self._clock = clock
        self._services: dict[str, dict[str, Instance]] = {}
        self._index: dict[str, str] = {}
        self._lock = threading.RLock()

    def _alive(self, inst: Instance, now: float) -> bool:
        return now - inst.last_heartbeat <= self.ttl

    def register(self, service: str, host: str, port: int, instance_id: str | None = None) -> Instance:
        """Announce an instance. Re-registering the same id refreshes it (idempotent)."""
        with self._lock:
            now = self._clock()
            iid = instance_id or uuid.uuid4().hex[:12]
            old = self._index.get(iid)
            if old is not None and old != service:
                raise ValueError(f"instance id {iid!r} already belongs to service {old!r}")
            inst = Instance(iid, service, host, port, registered_at=now, last_heartbeat=now)
            self._services.setdefault(service, {})[iid] = inst
            self._index[iid] = service
            return inst

    def heartbeat(self, instance_id: str) -> bool:
        """Liveness ping. False means 'I don't know you (or you already expired): register again'."""
        with self._lock:
            service = self._index.get(instance_id)
            if service is None:
                return False
            inst = self._services[service][instance_id]
            now = self._clock()
            if not self._alive(inst, now):
                self._drop(inst)
                return False
            inst.last_heartbeat = now
            return True

    def deregister(self, instance_id: str) -> bool:
        with self._lock:
            service = self._index.get(instance_id)
            if service is None:
                return False
            self._drop(self._services[service][instance_id])
            return True

    def discover(self, service: str) -> list[Instance]:
        """Live instances only, in a stable order (so client-side round-robin rotates predictably).

        Expiry is also checked here, so a lookup can never return a dead instance just because the
        sweeper has not run yet; the sweeper exists to reclaim memory and to purge services nobody queries.
        """
        with self._lock:
            now = self._clock()
            live = [i for i in self._services.get(service, {}).values() if self._alive(i, now)]
        return sorted(live, key=lambda i: i.id)

    def sweep(self) -> list[str]:
        """Remove every expired instance. Returns the removed ids."""
        with self._lock:
            now = self._clock()
            dead = [i for svc in self._services.values() for i in svc.values() if not self._alive(i, now)]
            for inst in dead:
                self._drop(inst)
            return [i.id for i in dead]

    def summary(self) -> dict[str, int]:
        with self._lock:
            now = self._clock()
            return {s: sum(self._alive(i, now) for i in m.values()) for s, m in self._services.items()}

    def _drop(self, inst: Instance) -> None:
        svc = self._services.get(inst.service, {})
        svc.pop(inst.id, None)
        if not svc:
            self._services.pop(inst.service, None)
        self._index.pop(inst.id, None)
