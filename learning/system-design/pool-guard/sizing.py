"""Little's Law pool sizing: L = lambda * W."""
from __future__ import annotations

import math


def avg_connections_in_use(request_rate_per_s: float, avg_query_s: float) -> float:
    if request_rate_per_s < 0 or avg_query_s < 0:
        raise ValueError("rate and query time must be non-negative")
    return request_rate_per_s * avg_query_s


def recommended_pool_size(request_rate_per_s: float, avg_query_s: float, headroom: float = 2.0) -> int:
    """Average concurrency times a headroom factor for variance, rounded up, minimum 1."""
    if headroom < 1:
        raise ValueError("headroom must be >= 1")
    return max(1, math.ceil(avg_connections_in_use(request_rate_per_s, avg_query_s) * headroom))


def max_throughput_per_s(pool_size: int, avg_query_s: float) -> float:
    """Ceiling on request rate for a given pool: pool_size / W."""
    if pool_size < 1 or avg_query_s <= 0:
        raise ValueError("pool_size >= 1 and avg_query_s > 0 required")
    return pool_size / avg_query_s
