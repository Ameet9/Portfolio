"""Request hedging: if the first replica has not answered within `delay`, ask another; the first answer wins and the
rest are cancelled. Only safe for idempotent requests."""
from __future__ import annotations

import asyncio
import math
import random
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field

Backend = Callable[[], Awaitable[str]]


def percentile(samples: Sequence[float], p: float) -> float:
    """Nearest-rank percentile (p in (0, 100]). Raises on empty input."""
    if not samples:
        raise ValueError("no samples")
    if not 0 < p <= 100:
        raise ValueError("p must be in (0, 100]")
    ordered = sorted(samples)
    return ordered[max(0, math.ceil(p / 100 * len(ordered)) - 1)]


@dataclass
class HedgeStats:
    requests: int = 0
    hedged: int = 0          # requests that sent at least a second copy
    extra_calls: int = 0     # total duplicate calls sent (the load cost)
    cancelled: int = 0       # losers cancelled after a winner returned
    failures: int = 0        # requests where every attempt failed
    latencies: list[float] = field(default_factory=list)

    @property
    def hedge_rate(self) -> float:
        return self.hedged / self.requests if self.requests else 0.0


async def hedged_call(backends: Sequence[Backend], delay: float, stats: HedgeStats | None = None, max_attempts: int | None = None) -> str:
    """Try backends in order. Attempt k+1 starts when `delay` passes with no answer OR when attempt k fails (a retry, immediately).
    Returns the first successful result. Raises the last error if every attempt fails."""
    if not backends:
        raise ValueError("need at least one backend")
    if delay < 0:
        raise ValueError("delay must be >= 0")
    limit = min(len(backends), max_attempts if max_attempts is not None else len(backends))
    if limit < 1:
        raise ValueError("max_attempts must be >= 1")
    loop = asyncio.get_running_loop()
    start = loop.time()
    pending: set[asyncio.Task[str]] = set()
    launched = 0
    last_error: BaseException | None = None
    if stats:
        stats.requests += 1

    def launch() -> None:
        nonlocal launched
        pending.add(asyncio.ensure_future(backends[launched]()))
        launched += 1

    launch()
    try:
        while pending:
            can_hedge = launched < limit
            done, _ = await asyncio.wait(pending, timeout=delay if can_hedge else None, return_when=asyncio.FIRST_COMPLETED)
            if not done:  # nobody answered within `delay`: hedge
                launch()
                continue
            for t in done:
                pending.discard(t)
                if t.cancelled():
                    continue
                if t.exception() is None:
                    if stats:
                        stats.latencies.append(loop.time() - start)
                        if launched > 1:
                            stats.hedged += 1
                            stats.extra_calls += launched - 1
                            stats.cancelled += len(pending)
                    return t.result()
                last_error = t.exception()
                if launched < limit:
                    launch()  # a failure is a retry signal: do not wait for the delay
        if stats:
            stats.failures += 1
        assert last_error is not None
        raise last_error
    finally:
        for t in pending:
            t.cancel()
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)


def make_backend(name: str, rng: random.Random, fast: float, slow: float, slow_prob: float, fail_prob: float = 0.0) -> Backend:
    """Simulated replica: usually `fast` seconds, with probability `slow_prob` it takes `slow`; may fail."""

    async def call() -> str:
        latency = slow if rng.random() < slow_prob else fast
        will_fail = rng.random() < fail_prob
        await asyncio.sleep(latency)
        if will_fail:
            raise RuntimeError(f"{name} failed")
        return name

    return call
