from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Callable, Optional

PENDING, PROCESSING, DONE, FAILED = "pending", "processing", "done", "failed"


@dataclass
class Job:
    job_id: str
    status: str = PENDING
    error: Optional[str] = None
    result_path: Optional[str] = None
    created: float = field(default_factory=time.time)
    updated: float = field(default_factory=time.time)


class JobStore:
    """In-memory and per-process: fine for one worker, wrong for several (see README)."""

    def __init__(self, clock: Callable[[], float] = time.time) -> None:
        self._jobs: dict[str, Job] = {}
        self._idem: dict[str, str] = {}
        self._lock = threading.Lock()
        self.clock = clock

    def create(self, job_id: str, idempotency_key: Optional[str] = None) -> tuple[Job, bool]:
        """Return (job, created). Same idempotency key -> the existing job, created=False."""
        with self._lock:
            if idempotency_key and idempotency_key in self._idem:
                return self._jobs[self._idem[idempotency_key]], False
            job = Job(job_id, created=self.clock(), updated=self.clock())
            self._jobs[job_id] = job
            if idempotency_key:
                self._idem[idempotency_key] = job_id
            return job, True

    def get(self, job_id: str) -> Optional[Job]:
        with self._lock:
            return self._jobs.get(job_id)

    def update(self, job_id: str, **fields) -> None:
        with self._lock:
            job = self._jobs[job_id]
            for k, v in fields.items():
                setattr(job, k, v)
            job.updated = self.clock()

    def purge_expired(self, ttl_s: float) -> list[Job]:
        """Remove finished jobs older than ttl so unclaimed results don't pile up forever."""
        cutoff = self.clock() - ttl_s
        with self._lock:
            dead = [j for j in self._jobs.values() if j.status in (DONE, FAILED) and j.updated < cutoff]
            for j in dead:
                del self._jobs[j.job_id]
            self._idem = {k: v for k, v in self._idem.items() if v in self._jobs}
            return dead
