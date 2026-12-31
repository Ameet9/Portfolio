"""ClosestPair: closest pair of 2D points. Brute force O(n^2) vs divide & conquer O(n log n).

Complexity: the strip is re-sorted by y at every level, so this is O(n log^2 n); passing y-sorted lists up the recursion
(like merge sort) gets the textbook O(n log n) - not done here, measured speed is already far ahead of brute force.
Returns (distance, (p, q)). Distances are compared SQUARED internally (no sqrt, exact for integer coordinates) and
the square root is taken once at the end. Duplicate points are legal: the answer is then 0.0.
`Stats` records how far ahead the strip scan ever had to look (the "at most 7" claim, measured).
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from itertools import combinations
from typing import Sequence

Point = tuple[float, float]


@dataclass
class Stats:
    strip_checks: int = 0            # distance computations inside strips
    max_lookahead: int = 0           # largest number of following points compared for any single strip point
    brute_calls: int = 0


def _d2(p: Point, q: Point) -> float:
    return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2


def closest_pair_brute(points: Sequence[Point]) -> tuple[float, tuple[Point, Point]]:
    if len(points) < 2:
        raise ValueError("need at least two points")
    best, pair = min(((_d2(p, q), (p, q)) for p, q in combinations(points, 2)), key=lambda t: t[0])
    return math.sqrt(best), pair


def closest_pair(points: Sequence[Point], stats: Stats | None = None) -> tuple[float, tuple[Point, Point]]:
    if len(points) < 2:
        raise ValueError("need at least two points")
    st = stats if stats is not None else Stats()
    px = sorted(points)                                         # by x, ties by y: ONE sort up front
    best, pair = _rec(px, st)                                   # recursion depth is log2(n): no recursion-limit worries
    return math.sqrt(best), pair


def _brute_sq(pts: list[Point], st: Stats) -> tuple[float, tuple[Point, Point]]:
    st.brute_calls += 1
    best, pair = math.inf, (pts[0], pts[1])
    for i in range(len(pts)):
        for j in range(i + 1, len(pts)):
            d = _d2(pts[i], pts[j])
            if d < best:
                best, pair = d, (pts[i], pts[j])
    return best, pair


def _rec(px: list[Point], st: Stats) -> tuple[float, tuple[Point, Point]]:
    n = len(px)
    if n <= 3:
        return _brute_sq(px, st)
    mid = n // 2
    mid_x = px[mid][0]
    dl, pl = _rec(px[:mid], st)
    dr, pr = _rec(px[mid:], st)
    best, pair = (dl, pl) if dl <= dr else (dr, pr)
    # strip: points whose x is within sqrt(best) of the dividing line (compare squared: dx^2 < best), sorted by y
    strip = sorted((p for p in px if (p[0] - mid_x) ** 2 < best), key=lambda p: p[1])
    for i in range(len(strip)):
        looked = 0
        for j in range(i + 1, len(strip)):
            if (strip[j][1] - strip[i][1]) ** 2 >= best:
                break                                           # y-gap alone already >= d: nothing further can beat it
            looked += 1
            st.strip_checks += 1
            d = _d2(strip[i], strip[j])
            if d < best:
                best, pair = d, (strip[i], strip[j])
        st.max_lookahead = max(st.max_lookahead, looked)
    return best, pair
