"""SLI / SLO / error budget and multi-window multi-burn-rate alerting (the technique from the Google SRE Workbook)."""
from __future__ import annotations

import bisect
import random
from dataclasses import dataclass


@dataclass(frozen=True)
class Request:
    ts: float          # seconds
    latency_ms: float
    status: int


def is_good(r: Request, latency_threshold_ms: float) -> bool:
    """The SLI's definition of a good event: not a server error AND fast enough."""
    return r.status < 500 and r.latency_ms < latency_threshold_ms


class RequestLog:
    """Time-ordered requests with prefix counts, so any window's good/total is two binary searches."""

    def __init__(self, requests: list[Request], latency_threshold_ms: float = 200.0) -> None:
        self.threshold = latency_threshold_ms
        self.requests = sorted(requests, key=lambda r: r.ts)
        self.ts = [r.ts for r in self.requests]
        self.bad_prefix = [0]
        for r in self.requests:
            self.bad_prefix.append(self.bad_prefix[-1] + (0 if is_good(r, latency_threshold_ms) else 1))

    def counts(self, start: float, end: float) -> tuple[int, int]:
        """(bad, total) for requests with start <= ts < end."""
        lo = bisect.bisect_left(self.ts, start)
        hi = bisect.bisect_left(self.ts, end)
        return self.bad_prefix[hi] - self.bad_prefix[lo], hi - lo

    def sli(self, start: float, end: float) -> float | None:
        """good / total over the window, or None when there was no traffic (no data is not 100% good)."""
        bad, total = self.counts(start, end)
        return None if total == 0 else (total - bad) / total


def error_budget(slo: float) -> float:
    if not 0 < slo < 1:
        raise ValueError("slo must be strictly between 0 and 1")
    return 1 - slo


def burn_rate(log: RequestLog, slo: float, now: float, window: float) -> float:
    """How many times faster than 'sustainable' the budget is being spent: observed error rate / allowed error rate.
    1.0 uses the budget exactly over the SLO period. No traffic burns nothing."""
    if window <= 0:
        raise ValueError("window must be > 0")
    bad, total = log.counts(now - window, now)
    return 0.0 if total == 0 else (bad / total) / error_budget(slo)


def budget_remaining(log: RequestLog, slo: float, now: float, period: float) -> float:
    """Fraction of the period's error budget still unspent (can go negative once exhausted)."""
    bad, total = log.counts(now - period, now)
    if total == 0:
        return 1.0
    return 1 - (bad / total) / error_budget(slo)


@dataclass(frozen=True)
class BurnRule:
    name: str
    long_window: float
    short_window: float
    threshold: float
    severity: str


HOUR = 3600.0
# From the SRE Workbook for a 30-day SLO: 2% of budget in 1h, 5% in 6h, 10% in 3d.
DEFAULT_RULES = (
    BurnRule("fast-burn", 1 * HOUR, 5 * 60.0, 14.4, "page"),
    BurnRule("slow-burn", 6 * HOUR, 30 * 60.0, 6.0, "page"),
    BurnRule("leak", 72 * HOUR, 6 * HOUR, 1.0, "ticket"),
)


@dataclass(frozen=True)
class AlertState:
    rule: BurnRule
    long_burn: float
    short_burn: float
    firing: bool


def evaluate(log: RequestLog, slo: float, now: float, rules: tuple[BurnRule, ...] = DEFAULT_RULES) -> list[AlertState]:
    """A rule fires only when BOTH windows exceed the threshold: the long window proves it is significant,
    the short one proves it is still happening (so the alert clears soon after the problem is fixed)."""
    out = []
    for r in rules:
        if r.short_window >= r.long_window:
            raise ValueError(f"rule {r.name}: short window must be shorter than the long window")
        lb = burn_rate(log, slo, now, r.long_window)
        sb = burn_rate(log, slo, now, r.short_window)
        out.append(AlertState(r, lb, sb, lb > r.threshold and sb > r.threshold))
    return out


def synthetic_traffic(n: int, duration: float, seed: int = 0, base_error_rate: float = 0.0005, slow_rate: float = 0.0005,
                      bad_patch: tuple[float, float, float] | None = None) -> list[Request]:
    """n requests spread uniformly over [0, duration). `bad_patch=(start, end, error_rate)` injects an incident."""
    if n < 0 or duration <= 0:
        raise ValueError("invalid traffic parameters")
    rng = random.Random(seed)
    out = []
    for _ in range(n):
        ts = rng.uniform(0, duration)
        err = base_error_rate
        if bad_patch and bad_patch[0] <= ts < bad_patch[1]:
            err = bad_patch[2]
        r = rng.random()
        status = 500 if r < err else 200
        latency = rng.uniform(300, 900) if rng.random() < slow_rate else rng.uniform(20, 120)
        out.append(Request(ts, latency, status))
    return out
