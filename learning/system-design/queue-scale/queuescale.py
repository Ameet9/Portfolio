"""QueueScale: an HPA-style autoscaler that sizes a worker pool from QUEUE DEPTH.

Kubernetes' HorizontalPodAutoscaler formula:  desired = ceil(current_replicas * metric / target)
For a queue the natural form is:               desired = ceil(depth / msgs_per_replica)   (how many workers would drain it in one target window)
Guard rails that stop flapping (all configurable):
  * tolerance        ignore small deviations
  * scale-up step    never add more than `max_up_step` replicas per tick
  * scale-down hold  only shrink to the MAX of recommendations seen during `down_window_s` (HPA's stabilization window)
  * min/max          hard bounds
Everything takes an injectable clock, queue and scaler so it is testable without Redis or Kubernetes.
"""
from __future__ import annotations

import math
import re
import subprocess
from collections import deque
from dataclasses import dataclass
from typing import Callable, Deque, Optional, Protocol


@dataclass(frozen=True)
class Policy:
    msgs_per_replica: int = 100          # target backlog one worker is allowed to carry
    min_replicas: int = 1
    max_replicas: int = 10
    tolerance: float = 0.1               # |depth/(replicas*target) - 1| below this -> do nothing
    max_up_step: int = 4
    down_window_s: float = 60.0

    def __post_init__(self) -> None:
        if self.msgs_per_replica < 1:
            raise ValueError("msgs_per_replica must be >= 1")
        if not 0 <= self.min_replicas <= self.max_replicas:
            raise ValueError("need 0 <= min_replicas <= max_replicas")
        if self.max_replicas < 1:
            raise ValueError("max_replicas must be >= 1")
        if not 0 <= self.tolerance < 1:
            raise ValueError("tolerance must be in [0, 1)")
        if self.max_up_step < 1 or self.down_window_s < 0:
            raise ValueError("max_up_step >= 1 and down_window_s >= 0 required")


def raw_desired(depth: int, p: Policy) -> int:
    """What the queue alone asks for, before damping: ceil(depth / target), clamped to [min, max]."""
    if depth < 0:
        raise ValueError("queue depth cannot be negative")
    return max(p.min_replicas, min(p.max_replicas, math.ceil(depth / p.msgs_per_replica)))


class Autoscaler:
    """Stateful decision maker. `decide(depth, current, now)` returns the replica count to run."""

    def __init__(self, policy: Policy) -> None:
        self.p = policy
        self._recs: Deque[tuple[float, int]] = deque()          # (time, raw recommendation) inside the scale-down window

    def decide(self, depth: int, current: int, now: float) -> int:
        p = self.p
        rec = raw_desired(depth, p)
        self._recs.append((now, rec))
        while self._recs and self._recs[0][0] < now - p.down_window_s:
            self._recs.popleft()
        if current < p.min_replicas:
            return min(p.min_replicas, current + p.max_up_step)
        capacity = max(1, current) * p.msgs_per_replica
        ratio = depth / capacity
        if current > 0 and abs(ratio - 1.0) <= p.tolerance:          # close enough to the target: do nothing (avoids flapping on noise)
            return current
        if rec > current:                                         # scale up: immediately, but in bounded steps
            return min(rec, current + p.max_up_step, p.max_replicas)
        if rec < current:                                         # scale down: only to the highest recommendation of the recent window
            stable = max(r for _, r in self._recs)
            return min(current, max(stable, p.min_replicas))
        return current


class QueueDepth(Protocol):
    def depth(self) -> int: ...


class Scaler(Protocol):
    def current(self) -> int: ...
    def scale_to(self, n: int) -> None: ...


class RedisListDepth:
    """LLEN of a Redis list (the usual work queue). `client` is a redis-py client."""

    def __init__(self, client, key: str) -> None:
        self.client, self.key = client, key

    def depth(self) -> int:
        return int(self.client.llen(self.key))


_K8S_NAME = re.compile(r"^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$")


class KubectlScaler:
    """`kubectl scale deployment NAME --replicas=N`. Arguments go as a LIST (never through a shell) and names are validated, so a
    hostile deployment name can't inject flags or commands. dry_run=True (default) only records the command."""

    def __init__(self, deployment: str, namespace: str = "default", dry_run: bool = True, run=subprocess.run) -> None:
        for what, v in (("deployment", deployment), ("namespace", namespace)):
            if not _K8S_NAME.match(v):
                raise ValueError(f"invalid {what} name {v!r}")
        self.deployment, self.namespace, self.dry_run, self._run = deployment, namespace, dry_run, run
        self.commands: list[list[str]] = []
        self._current = 1

    def command(self, n: int) -> list[str]:
        if not isinstance(n, int) or isinstance(n, bool) or n < 0:
            raise ValueError("replicas must be a non-negative int")
        return ["kubectl", "scale", f"deployment/{self.deployment}", f"--replicas={n}", "-n", self.namespace]

    def current(self) -> int:
        return self._current

    def scale_to(self, n: int) -> None:
        cmd = self.command(n)
        self.commands.append(cmd)
        if not self.dry_run:
            self._run(cmd, check=True, timeout=30)
        self._current = n


class Controller:
    """One tick = read depth, decide, act only if the target changed."""

    def __init__(self, queue: QueueDepth, scaler: Scaler, policy: Policy, clock: Callable[[], float]) -> None:
        self.queue, self.scaler, self.clock = queue, scaler, clock
        self.scale = Autoscaler(policy)
        self.history: list[tuple[float, int, int, int]] = []     # (t, depth, before, after)
        self.errors = 0

    def tick(self) -> Optional[int]:
        now = self.clock()
        try:
            depth = self.queue.depth()
        except Exception:
            self.errors += 1                                      # metric source down: do NOT guess, keep the current size
            return None
        cur = self.scaler.current()
        want = self.scale.decide(depth, cur, now)
        if want != cur:
            try:
                self.scaler.scale_to(want)
            except Exception:
                self.errors += 1
                return None
        self.history.append((now, depth, cur, want))
        return want


# --------------------------------------------------------------------------- simulation
@dataclass
class SimResult:
    name: str
    max_depth: int
    avg_depth: float
    max_wait_s: float
    replica_seconds: float
    final_depth: int
    max_replicas: int
    changes: int


def simulate(name: str, arrivals: Callable[[int], int], seconds: int, rate_per_worker: float, policy: Optional[Policy] = None,
             static: Optional[int] = None, tick_every: int = 5, startup_delay: int = 10, seed_depth: int = 0) -> SimResult:
    """1-second steps. Each worker drains `rate_per_worker` msgs/s. New workers take `startup_delay` s before they work
    (image pull / boot), which is why reactive scaling lags the burst. `arrivals(t)` = messages arriving in second t."""
    depth, workers, pending = seed_depth, (static if static is not None else (policy.min_replicas if policy else 1)), []
    t_now = [0.0]
    sim_q = type("Q", (), {"depth": lambda self: int(depth)})()

    class Sc:
        def current(self_) -> int:
            return workers + len(pending)

        def scale_to(self_, n: int) -> None:
            nonlocal workers, pending
            cur = workers + len(pending)
            if n > cur:
                pending += [startup_delay] * (n - cur)
            elif n < cur:
                drop = cur - n
                cut = min(drop, len(pending)); pending = pending[cut:]; drop -= cut
                workers -= drop
    ctl = Controller(sim_q, Sc(), policy, lambda: t_now[0]) if static is None and policy else None
    carry, area, repl_s, maxd, maxrep, changes, wait = 0.0, 0, 0.0, 0, workers, 0, 0.0
    for t in range(seconds):
        t_now[0] = float(t)
        depth += arrivals(t)
        pending = [p - 1 for p in pending]
        workers += sum(1 for p in pending if p <= 0)
        pending = [p for p in pending if p > 0]
        if ctl and t % tick_every == 0:
            before = workers + len(pending)
            ctl.tick()
            changes += before != workers + len(pending)
        carry += workers * rate_per_worker
        done = min(depth, int(carry))
        depth -= done; carry -= done
        area += depth; repl_s += workers + len(pending); maxd = max(maxd, depth); maxrep = max(maxrep, workers + len(pending))
        if workers:
            wait = max(wait, depth / (workers * rate_per_worker))
        elif depth:
            wait = max(wait, float("inf"))
    return SimResult(name, maxd, area / seconds, wait, repl_s, depth, maxrep, changes)


def burst(base: int, peak: int, start: int, end: int) -> Callable[[int], int]:
    return lambda t: peak if start <= t < end else base
