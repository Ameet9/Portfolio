"""Convex hull by Graham scan (monotone-chain variant: sort once, build lower and upper hull)."""
from __future__ import annotations

Point = tuple[float, float]


def cross(o: Point, a: Point, b: Point) -> float:
    """>0 left turn (counter-clockwise), <0 right turn, 0 collinear."""
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def convex_hull(points: list[Point]) -> list[Point]:
    """Hull vertices in counter-clockwise order starting at the lowest-leftmost point.
    Collinear points on edges are excluded. Duplicates are ignored. <=2 distinct points are returned as-is (sorted)."""
    pts = sorted(set(points))
    if len(pts) <= 2:
        return pts
    lower: list[Point] = []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    upper: list[Point] = []
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    hull = lower[:-1] + upper[:-1]
    return hull if len(hull) >= 3 else [pts[0], pts[-1]]  # all points collinear


def hull_area(hull: list[Point]) -> float:
    return abs(sum(hull[i][0] * hull[(i + 1) % len(hull)][1] - hull[(i + 1) % len(hull)][0] * hull[i][1] for i in range(len(hull)))) / 2 if len(hull) >= 3 else 0.0


def brute_force_hull(points: list[Point]) -> set[Point]:
    """O(n^3) oracle: a point is a vertex iff some line through it and another point has all others strictly on one side or collinear-inside."""
    pts = sorted(set(points))
    if len(pts) <= 2:
        return set(pts)
    out = set()
    for a in pts:
        for b in pts:
            if a == b:
                continue
            sides = [cross(a, b, c) for c in pts if c != a and c != b]
            if all(s >= 0 for s in sides) or all(s <= 0 for s in sides):
                # a-b is a supporting line; the extreme points on it are hull vertices
                on = [c for c in pts if cross(a, b, c) == 0]
                out.add(min(on)); out.add(max(on))
    return out
