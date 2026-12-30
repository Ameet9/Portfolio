"""NearMe: k-nearest-neighbour search with a KD-tree (2-D by default, any dimension works).

Build: recursively split on the median along a cycling axis (O(n log n)).
Query: descend toward the query point, then on the way back only visit the far side if the splitting plane is closer
than the current k-th best distance (that pruning is the entire point). Distances are squared Euclidean internally.
For geographic use, see `to_xyz` (unit-sphere 3-D points) so straight-line distance ranks like great-circle distance.
"""
from __future__ import annotations

import heapq
import math
import sys
from dataclasses import dataclass
from typing import Optional, Sequence

Point = tuple[float, ...]


@dataclass
class _Node:
    point: Point
    payload: object
    axis: int
    left: Optional["_Node"] = None
    right: Optional["_Node"] = None


def sq_dist(a: Sequence[float], b: Sequence[float]) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b))


class KDTree:
    def __init__(self, items: Sequence[tuple[Point, object]], dims: int | None = None) -> None:
        items = list(items)
        if dims is None:
            dims = len(items[0][0]) if items else 2
        if dims < 1:
            raise ValueError("dims must be >= 1")
        for p, _ in items:
            if len(p) != dims:
                raise ValueError(f"point {p!r} does not have {dims} coordinates")
            if any(not math.isfinite(c) for c in p):
                raise ValueError(f"point {p!r} has a non-finite coordinate")
        self.dims = dims
        self._n = len(items)
        self.visited = 0                                    # nodes examined by the last query (instrumentation)
        self._root = self._build(items, 0)

    def __len__(self) -> int:
        return self._n

    def _build(self, items: list, depth: int) -> Optional[_Node]:
        if not items:
            return None
        axis = depth % self.dims
        items.sort(key=lambda it: it[0][axis])              # O(n log n) per level -> O(n log^2 n) total; simple and fine here
        mid = len(items) // 2
        # equal coordinates may land on either side, so queries must treat the plane test as <= / >= (they do)
        node = _Node(items[mid][0], items[mid][1], axis)
        node.left = self._build(items[:mid], depth + 1)
        node.right = self._build(items[mid + 1:], depth + 1)
        return node

    def nearest(self, q: Sequence[float], k: int = 1, max_dist: float | None = None) -> list[tuple[float, Point, object]]:
        """Up to k nearest as (distance, point, payload), closest first. Ties are broken by insertion into the heap, not guaranteed stable."""
        if k < 1:
            raise ValueError("k must be >= 1")
        if len(q) != self.dims:
            raise ValueError(f"query must have {self.dims} coordinates")
        if any(not math.isfinite(c) for c in q):
            raise ValueError("query has a non-finite coordinate")
        limit = math.inf if max_dist is None else max_dist ** 2
        heap: list[tuple[float, int, Point, object]] = []   # max-heap via negated distance
        counter = 0
        self.visited = 0

        def search(n: Optional[_Node]) -> None:
            nonlocal counter
            if n is None:
                return
            self.visited += 1
            d = sq_dist(q, n.point)
            if d <= limit:
                counter += 1
                if len(heap) < k:
                    heapq.heappush(heap, (-d, counter, n.point, n.payload))
                elif d < -heap[0][0]:
                    heapq.heapreplace(heap, (-d, counter, n.point, n.payload))
            diff = q[n.axis] - n.point[n.axis]
            near, far = (n.left, n.right) if diff <= 0 else (n.right, n.left)
            search(near)
            bound = limit if len(heap) < k else min(limit, -heap[0][0])
            if diff * diff <= bound:                        # the plane is within reach of the best-so-far sphere
                search(far)

        search(self._root)
        return [(math.sqrt(-nd), p, pl) for nd, _, p, pl in sorted(heap, key=lambda h: (-h[0], h[1]))]

    def within(self, q: Sequence[float], radius: float) -> list[tuple[float, Point, object]]:
        if radius < 0:
            raise ValueError("radius must be >= 0")
        return self.nearest(q, k=max(1, self._n), max_dist=radius) if self._n else []


def brute_nearest(items: Sequence[tuple[Point, object]], q: Sequence[float], k: int = 1) -> list[tuple[float, Point, object]]:
    """O(n log k) oracle."""
    return [(math.sqrt(d), p, pl) for d, p, pl in heapq.nsmallest(k, ((sq_dist(q, p), p, pl) for p, pl in items), key=lambda t: t[0])]


EARTH_RADIUS_KM = 6371.0088


def to_xyz(lat: float, lon: float) -> Point:
    """Lat/lon degrees -> point on the unit sphere. Nearest by straight-line distance == nearest by great-circle distance,
    and (unlike raw lat/lon) there is no wrap-around at the antimeridian and no distortion near the poles."""
    if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
        raise ValueError("lat must be in [-90, 90] and lon in [-180, 180]")
    la, lo = math.radians(lat), math.radians(lon)
    return (math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la))


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def chord_to_km(chord: float) -> float:
    """Unit-sphere straight-line distance -> great-circle km."""
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, chord / 2))


class PlaceIndex:
    """Places on Earth: `PlaceIndex([(name, lat, lon), ...]).near(lat, lon, k)` -> [(km, name)]."""

    def __init__(self, places: Sequence[tuple[str, float, float]]) -> None:
        self._tree = KDTree([(to_xyz(lat, lon), name) for name, lat, lon in places], dims=3)

    def near(self, lat: float, lon: float, k: int = 5, max_km: float | None = None) -> list[tuple[float, str]]:
        max_chord = None if max_km is None else 2 * math.sin(min(math.pi, max_km / EARTH_RADIUS_KM) / 2)
        return [(chord_to_km(d), name) for d, _, name in self._tree.nearest(to_xyz(lat, lon), k, max_chord)]  # type: ignore[misc]


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python nearme.py LAT LON   (nearest world cities from a built-in list)")
    CITIES = [("London", 51.5074, -0.1278), ("Paris", 48.8566, 2.3522), ("New York", 40.7128, -74.0060), ("Tokyo", 35.6762, 139.6503),
              ("Sydney", -33.8688, 151.2093), ("Mumbai", 19.0760, 72.8777), ("Cairo", 30.0444, 31.2357), ("Sao Paulo", -23.5505, -46.6333),
              ("Los Angeles", 34.0522, -118.2437), ("Singapore", 1.3521, 103.8198), ("Fiji (Suva)", -18.1416, 178.4419), ("Honolulu", 21.3069, -157.8583)]
    for km, name in PlaceIndex(CITIES).near(float(sys.argv[1]), float(sys.argv[2]), 3):
        print(f"{name:<14} {km:>9.1f} km")
