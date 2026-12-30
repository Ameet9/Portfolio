"""BackpressureLab: what happens when a producer is faster than its consumer?

Three policies, same producer/consumer, same instrumentation:
  unbounded : queue grows without limit  -> latency and memory grow forever
  block     : bounded queue, put() waits -> producer is slowed to the consumer's pace (backpressure)
  shed      : bounded queue, put_nowait  -> excess items are dropped and counted (load shedding)

Time is injectable (`clock`/`sleep`) so tests can run a deterministic virtual-time simulation as well as real threads.
"""
from __future__ import annotations

import queue
import statistics
import threading
import time
from dataclasses import dataclass, field
from typing import Callable

POLICIES = ("unbounded", "block", "shed")


@dataclass
class Stats:
    policy: str
    produced_attempts: int = 0
    accepted: int = 0
    dropped: int = 0
    consumed: int = 0
    failed: int = 0                                              # jobs whose work() raised (still counted in consumed)
    max_depth: int = 0
    latencies: list[float] = field(default_factory=list)        # enqueue -> dequeue-complete, seconds
    producer_blocked_s: float = 0.0                              # total time put() waited (block policy)

    @property
    def p50(self) -> float:
        return statistics.median(self.latencies) if self.latencies else 0.0

    @property
    def p99(self) -> float:
        if not self.latencies:
            return 0.0
        s = sorted(self.latencies)
        return s[min(len(s) - 1, int(len(s) * 0.99))]

    def summary(self) -> dict:
        return {"policy": self.policy, "attempts": self.produced_attempts, "accepted": self.accepted, "dropped": self.dropped,
                "consumed": self.consumed, "max_depth": self.max_depth, "p50_ms": round(self.p50 * 1000, 1),
                "p99_ms": round(self.p99 * 1000, 1), "blocked_s": round(self.producer_blocked_s, 2)}


class Pipeline:
    """One queue, N attempts to enqueue, one worker thread."""

    def __init__(self, policy: str, capacity: int, work: Callable[[object], None],
                 clock: Callable[[], float] = time.monotonic) -> None:
        if policy not in POLICIES:
            raise ValueError(f"unknown policy {policy!r}; choose from {POLICIES}")
        if policy != "unbounded" and capacity < 1:
            raise ValueError("capacity must be >= 1 for bounded policies")
        self.policy = policy
        self.stats = Stats(policy)
        self._clock = clock
        self._work = work
        self._q: queue.Queue = queue.Queue(maxsize=0 if policy == "unbounded" else capacity)
        self._lock = threading.Lock()
        self._worker = threading.Thread(target=self._run, daemon=True)
        self._stop = object()
        self._started = False

    def start(self) -> "Pipeline":
        if not self._started:
            self._started = True
            self._worker.start()
        return self

    def submit(self, item: object) -> bool:
        """Offer one item. Returns False only when the shed policy dropped it."""
        with self._lock:
            self.stats.produced_attempts += 1
        enq = self._clock()
        if self.policy == "shed":
            try:
                self._q.put_nowait((enq, item))
            except queue.Full:
                with self._lock:
                    self.stats.dropped += 1
                return False
        else:
            self._q.put((enq, item))                              # blocks if bounded and full
            waited = self._clock() - enq
            if self.policy == "block":
                with self._lock:
                    self.stats.producer_blocked_s += waited
        with self._lock:
            self.stats.accepted += 1
            self.stats.max_depth = max(self.stats.max_depth, self._q.qsize())
        return True

    def _run(self) -> None:
        while True:
            got = self._q.get()
            if got is self._stop:
                self._q.task_done()
                return
            enq, item = got
            ok = True
            try:
                self._work(item)
            except Exception:                                     # one bad job must not kill the worker and silently stall the queue
                ok = False
            finally:
                with self._lock:
                    self.stats.consumed += 1
                    self.stats.failed += 0 if ok else 1
                    self.stats.latencies.append(self._clock() - enq)
                self._q.task_done()

    def drain_and_stop(self, timeout: float | None = None) -> None:
        """Wait until everything accepted so far is processed, then stop the worker."""
        self._q.put(self._stop)                                   # sentinel always last (blocks if bounded+full: fine, we are draining)
        self._worker.join(timeout)
        if self._worker.is_alive():
            raise TimeoutError("worker did not finish in time")

    def depth(self) -> int:
        return self._q.qsize()


def run_experiment(policy: str, *, capacity: int = 10, n: int = 200, produce_interval: float = 0.001,
                   work_time: float = 0.005) -> dict:
    """Producer offers one item every `produce_interval`; consumer needs `work_time` each (5x slower by default)."""
    p = Pipeline(policy, capacity, lambda _x: time.sleep(work_time)).start()
    t0 = time.monotonic()
    for i in range(n):
        p.submit(i)
        time.sleep(produce_interval)
    produce_done = time.monotonic() - t0
    p.drain_and_stop(timeout=60)
    out = p.stats.summary()
    out["producer_finished_s"] = round(produce_done, 2)
    out["total_s"] = round(time.monotonic() - t0, 2)
    return out


if __name__ == "__main__":
    print(f"{'policy':<10} {'accepted':>8} {'dropped':>7} {'max_depth':>9} {'p50 ms':>8} {'p99 ms':>8} {'producer s':>10} {'total s':>8}")
    for pol in POLICIES:
        r = run_experiment(pol)
        print(f"{r['policy']:<10} {r['accepted']:>8} {r['dropped']:>7} {r['max_depth']:>9} {r['p50_ms']:>8} {r['p99_ms']:>8} {r['producer_finished_s']:>10} {r['total_s']:>8}")
