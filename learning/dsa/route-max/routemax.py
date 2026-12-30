"""RouteMax: exact shortest tour (Travelling Salesman) with Held-Karp bitmask dynamic programming.

dp[mask][j] = cheapest way to start at `start`, visit exactly the cities in `mask`, and end at j.
Time O(n^2 * 2^n), memory O(n * 2^n)  -- versus brute force O(n!). Practical to n ~ 20 in Python.
"""
from __future__ import annotations

import itertools
import math
from typing import Sequence

INF = float("inf")
MAX_N = 22                       # 2^22 * 22 table entries ~ 90M: refuse rather than exhaust memory


def _validate(dist: Sequence[Sequence[float]]) -> int:
    n = len(dist)
    if n == 0:
        raise ValueError("need at least one city")
    if n > MAX_N:
        raise ValueError(f"n={n} is too large for exact Held-Karp (max {MAX_N})")
    for i, row in enumerate(dist):
        if len(row) != n:
            raise ValueError("distance matrix must be square")
        for j, d in enumerate(row):
            if d != d or d < 0:
                raise ValueError("distances must be non-negative numbers (no NaN)")
    return n


def held_karp(dist: Sequence[Sequence[float]], start: int = 0, round_trip: bool = True) -> tuple[float, list[int]]:
    """Return (cost, order). `order` begins at start; for a round trip it ends back at start. math.inf if unreachable."""
    n = _validate(dist)
    if not 0 <= start < n:
        raise ValueError("start out of range")
    if n == 1:
        return 0.0, [start, start] if round_trip else [start]
    others = [c for c in range(n) if c != start]
    m = len(others)                                   # work on the other cities; bit i <-> others[i]
    full = (1 << m) - 1
    dp = [[INF] * m for _ in range(1 << m)]
    parent = [[-1] * m for _ in range(1 << m)]
    for j in range(m):
        dp[1 << j][j] = dist[start][others[j]]
    for mask in range(1, full + 1):
        row = dp[mask]
        for j in range(m):
            cur = row[j]
            if cur == INF or not (mask >> j) & 1:
                continue
            for k in range(m):
                if (mask >> k) & 1:
                    continue
                nmask = mask | (1 << k)
                cand = cur + dist[others[j]][others[k]]
                if cand < dp[nmask][k]:
                    dp[nmask][k] = cand
                    parent[nmask][k] = j
    best, last = INF, -1
    for j in range(m):
        total = dp[full][j] + (dist[others[j]][start] if round_trip else 0)
        if total < best:
            best, last = total, j
    if last < 0:
        return INF, []
    path, mask, j = [], full, last
    while j != -1:
        path.append(others[j])
        pj = parent[mask][j]
        mask ^= 1 << j
        j = pj
    path.reverse()
    order = [start] + path + ([start] if round_trip else [])
    return best, order


def brute_force(dist: Sequence[Sequence[float]], start: int = 0, round_trip: bool = True) -> tuple[float, list[int]]:
    n = _validate(dist)
    if n == 1:
        return 0.0, [start, start] if round_trip else [start]
    others = [c for c in range(n) if c != start]
    best, best_order = INF, []
    for perm in itertools.permutations(others):
        order = [start, *perm] + ([start] if round_trip else [])
        cost = tour_cost(dist, order)
        if cost < best:
            best, best_order = cost, order
    return best, best_order


def tour_cost(dist: Sequence[Sequence[float]], order: Sequence[int]) -> float:
    return sum(dist[a][b] for a, b in zip(order, order[1:]))


def euclidean_matrix(points: Sequence[tuple[float, float]]) -> list[list[float]]:
    return [[math.hypot(a[0] - b[0], a[1] - b[1]) for b in points] for a in points]


def nearest_neighbour(dist: Sequence[Sequence[float]], start: int = 0) -> tuple[float, list[int]]:
    """The greedy heuristic people reach for first. Fast, but not optimal; used to show the gap."""
    n = _validate(dist)
    seen, order = {start}, [start]
    while len(seen) < n:
        cur = order[-1]
        nxt = min((c for c in range(n) if c not in seen), key=lambda c: dist[cur][c])
        seen.add(nxt)
        order.append(nxt)
    order.append(start)
    return tour_cost(dist, order), order
