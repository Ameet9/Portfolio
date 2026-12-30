"""CronLock: run a scheduled job exactly once per cycle across N replicas, using a Redis lock.

Acquire : SET key token NX PX ttl         (one atomic command: "check" and "take" cannot be separated)
Release : Lua compare-and-delete          (delete only if the stored token is still OURS)
Works with any redis-py compatible client (real Redis, or the MiniRedis server in ../mini-redis for tests).
"""
from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Callable, Optional

RELEASE_SCRIPT = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end'


class CronLock:
    """One lock attempt = one CronLock object = one random token (so a replica can never mistake an OLD lock of its own for its current one)."""

    def __init__(self, client, key: str, ttl_s: float) -> None:
        if ttl_s <= 0:
            raise ValueError("ttl must be > 0")
        self.client, self.key, self.ttl_ms = client, key, max(1, int(ttl_s * 1000))
        self.token = uuid.uuid4().hex
        self.held = False

    def acquire(self) -> bool:
        self.held = bool(self.client.set(self.key, self.token, nx=True, px=self.ttl_ms))   # None -> False
        return self.held

    def release(self) -> bool:
        """True if WE deleted it; False if it had already expired/been taken over (nothing of anyone else's is touched)."""
        if not self.held:
            return False
        self.held = False
        return bool(self.client.eval(RELEASE_SCRIPT, 1, self.key, self.token))

    def naive_release(self) -> None:
        """The WRONG way (plain DEL). Kept only so tests can demonstrate the bug it causes."""
        self.client.delete(self.key)
        self.held = False


@dataclass
class Run:
    replica: str
    start: float
    end: float
    cycle: int


@dataclass
class Report:
    runs: list[Run] = field(default_factory=list)
    skipped: dict[str, int] = field(default_factory=dict)
    cycles: int = 0

    def per_cycle(self) -> list[int]:
        counts = [0] * self.cycles
        for r in self.runs:
            if 0 <= r.cycle < self.cycles:
                counts[r.cycle] += 1
        return counts


STRATEGIES = ("none", "lock_release", "lock_ttl_only", "window_key")


def simulate(client_factory: Callable[[], object], strategy: str, replicas: int = 3, cycles: int = 6, period: float = 0.4,
             ttl: float = 0.32, job_time: float = 0.05, jitter: float = 0.0, key: str = "cronlock:dailyreport",
             crash: Optional[Callable[[str, int], bool]] = None, job_time_fn: Optional[Callable[[str, int], float]] = None) -> Report:
    """Each replica is a thread with its own client and its own timer. At every cycle boundary (+ per-replica jitter) it tries to run the job.
    strategy:
      none          every replica runs the job (the bug)
      lock_release  take the lock, run, release it right away
      lock_ttl_only take the lock, run, DON'T release; let the TTL cover the rest of the window
      window_key    one key per cycle window (key:<window>), SET NX with a TTL longer than the window; naturally idempotent
    crash(replica, cycle) -> True makes the lock holder die inside the job (no release, no end-of-job bookkeeping beyond the run record)."""
    if strategy not in STRATEGIES:
        raise ValueError(f"unknown strategy {strategy!r}")
    report = Report(cycles=cycles, skipped={f"r{i}": 0 for i in range(replicas)})
    lock = threading.Lock()
    clients = [client_factory() for _ in range(replicas)]
    for cl in clients:
        cl.ping()                                             # connect BEFORE the clock starts: first-connect latency must not eat cycles
    t0 = time.monotonic() + 0.2                               # common start so cycles line up

    def replica(idx: int) -> None:
        name = f"r{idx}"
        client = clients[idx]
        for c in range(cycles):
            due = t0 + c * period + (jitter * idx / max(1, replicas - 1) if replicas > 1 else 0)
            time.sleep(max(0.0, due - time.monotonic()))
            held: Optional[CronLock] = None
            if strategy != "none":
                k = key if strategy != "window_key" else f"{key}:{c}"   # the NOMINAL slot id, not a time derived from this replica's jittered clock
                held = CronLock(client, k, ttl if strategy != "window_key" else period * 3)
                if not held.acquire():
                    with lock:
                        report.skipped[name] += 1
                    continue
            start = time.monotonic()
            crashed = crash is not None and crash(name, c)
            time.sleep((job_time_fn(name, c) if job_time_fn else job_time) / (2 if crashed else 1))
            with lock:
                report.runs.append(Run(name, start, time.monotonic(), int((start - t0 + 0.02 * period) // period)))
            if crashed:
                continue                                      # died: lock is left behind to expire on its own
            if held is not None and strategy == "lock_release":
                held.release()

    threads = [threading.Thread(target=replica, args=(i,)) for i in range(replicas)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return report
