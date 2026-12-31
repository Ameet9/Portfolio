"""Retry backoff strategies and a deterministic virtual-time simulator that measures the thundering herd.

Strategies follow the AWS Architecture Blog post "Exponential Backoff And Jitter" (Full, Equal, Decorrelated jitter).
Every strategy is a function (attempt, previous_delay, rng) -> delay in seconds, so it can be tested without sleeping.
"""
from __future__ import annotations

import heapq
import random
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass

Strategy = Callable[[int, float, random.Random], float]


def fixed(base: float = 1.0, cap: float = 60.0) -> Strategy:
    return lambda attempt, prev, rng: min(cap, base)


def exponential(base: float = 0.1, cap: float = 60.0) -> Strategy:
    """delay = min(cap, base * 2^attempt): clients stay synchronised."""
    return lambda attempt, prev, rng: min(cap, base * 2 ** attempt)


def full_jitter(base: float = 0.1, cap: float = 60.0) -> Strategy:
    """delay = uniform(0, min(cap, base * 2^attempt))."""
    return lambda attempt, prev, rng: rng.uniform(0, min(cap, base * 2 ** attempt))


def equal_jitter(base: float = 0.1, cap: float = 60.0) -> Strategy:
    """Half is guaranteed, half is random: delay = t/2 + uniform(0, t/2) with t = min(cap, base * 2^attempt)."""
    def f(attempt: int, prev: float, rng: random.Random) -> float:
        t = min(cap, base * 2 ** attempt)
        return t / 2 + rng.uniform(0, t / 2)
    return f


def decorrelated_jitter(base: float = 0.1, cap: float = 60.0) -> Strategy:
    """delay = min(cap, uniform(base, previous_delay * 3)); the first delay uses prev = base."""
    def f(attempt: int, prev: float, rng: random.Random) -> float:
        prev = max(prev, base)
        return min(cap, rng.uniform(base, prev * 3))
    return f


STRATEGIES: dict[str, Callable[..., Strategy]] = {
    "fixed": fixed, "exponential": exponential, "full": full_jitter, "equal": equal_jitter, "decorrelated": decorrelated_jitter,
}


@dataclass
class SimResult:
    strategy: str
    total_requests: int
    successes: int
    gave_up: int
    peak_per_bucket: int          # highest number of requests landing in any one time bucket (includes the unavoidable first burst)
    retry_peak: int               # same, counting only retries (attempt >= 1): the herd the strategy is responsible for
    finish_time: float            # when the last client finished (success or give-up)
    mean_attempts: float
    histogram: dict[int, int]     # bucket index -> requests


def simulate(strategy: Strategy, name: str = "", clients: int = 200, capacity_per_bucket: int = 50, bucket: float = 0.1,
             max_attempts: int = 8, seed: int = 0, outage_until: float = 0.0, jitter_start: float = 0.0) -> SimResult:
    """Virtual-time simulation. All clients first call at t=0 (a synchronised start, e.g. right after a deploy).
    The server accepts at most `capacity_per_bucket` calls per `bucket` seconds (and none before `outage_until`);
    other calls fail and the client retries after strategy(attempt, prev, rng). Deterministic for a given seed."""
    if clients < 0 or capacity_per_bucket < 0 or bucket <= 0 or max_attempts < 1:
        raise ValueError("invalid simulation parameters")
    rng = random.Random(seed)
    events: list[tuple[float, int, int, float]] = []  # (time, client id, attempt, previous delay)
    for c in range(clients):
        heapq.heappush(events, (jitter_start, c, 0, 0.0))
    load: Counter[int] = Counter()
    retry_load: Counter[int] = Counter()
    served: Counter[int] = Counter()
    successes = gave_up = 0
    finish = 0.0
    attempts_total = 0
    while events:
        t, c, attempt, prev = heapq.heappop(events)
        b = int(t / bucket)
        load[b] += 1
        if attempt >= 1:
            retry_load[b] += 1
        attempts_total += 1
        finish = max(finish, t)
        if t >= outage_until and served[b] < capacity_per_bucket:
            served[b] += 1
            successes += 1
            continue
        if attempt + 1 >= max_attempts:
            gave_up += 1
            continue
        delay = strategy(attempt, prev, rng)
        heapq.heappush(events, (t + delay, c, attempt + 1, delay))
    total = sum(load.values())
    return SimResult(name, total, successes, gave_up, max(load.values(), default=0), max(retry_load.values(), default=0), finish,
                     attempts_total / clients if clients else 0.0, dict(sorted(load.items())))


def ascii_histogram(res: SimResult, width: int = 40, max_rows: int = 12) -> str:
    peak = max(res.histogram.values(), default=1)
    rows = list(res.histogram.items())[:max_rows]
    return "\n".join(f"{b * 0.1:5.1f}s |{'#' * max(1, round(n / peak * width))} {n}" for b, n in rows)
