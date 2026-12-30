"""TrendTrack: a Count-Min Sketch and a heavy-hitters (top-K) tracker.

A depth x width grid of counters. add() increments one counter per row (chosen by that row's hash);
estimate() returns the MINIMUM of the item's counters. Collisions only ever add counts from other
items, so every counter is >= the true count and the minimum is the least-polluted one: the estimate
never underestimates. With width = ceil(e/eps) and depth = ceil(ln(1/delta)),
estimate <= true + eps * N with probability >= 1 - delta (N = total events added).
"""
from __future__ import annotations

import hashlib
import heapq
import math
from array import array


def _bytes(item: object) -> bytes:
    if isinstance(item, bytes):
        return b"b" + item
    if isinstance(item, str):
        return b"s" + item.encode("utf-8")
    if isinstance(item, int) and not isinstance(item, bool):
        return b"i" + str(item).encode()
    raise TypeError("items must be str, bytes or int")


class CountMinSketch:
    def __init__(self, width: int, depth: int, seed: int = 0, conservative: bool = False) -> None:
        if not (isinstance(width, int) and isinstance(depth, int)) or width < 1 or depth < 1:
            raise ValueError("width and depth must be positive integers")
        self.width, self.depth, self.seed, self.conservative = width, depth, seed, conservative
        self.table = [array("Q", bytes(8 * width)) for _ in range(depth)]   # 64-bit counters, 8 bytes each
        self.total = 0

    @classmethod
    def from_error(cls, eps: float, delta: float, seed: int = 0, conservative: bool = False) -> "CountMinSketch":
        if not (0 < eps < 1 and 0 < delta < 1):
            raise ValueError("eps and delta must be in (0, 1)")
        return cls(math.ceil(math.e / eps), math.ceil(math.log(1 / delta)), seed, conservative)

    def _cols(self, item: object) -> list[int]:
        """One column per row from a single 128-bit digest (double hashing: h1 + i*h2)."""
        d = hashlib.blake2b(_bytes(item), digest_size=16, key=self.seed.to_bytes(8, "big", signed=False)).digest()
        h1, h2 = int.from_bytes(d[:8], "big"), int.from_bytes(d[8:], "big") | 1
        return [(h1 + i * h2) % self.width for i in range(self.depth)]

    def add(self, item: object, count: int = 1) -> None:
        if isinstance(count, bool) or not isinstance(count, int) or count < 0:
            raise ValueError("count must be a non-negative integer")
        if count == 0:
            return
        cols = self._cols(item)
        if self.conservative:
            # Conservative update: only raise counters that are below (current minimum + count).
            target = min(self.table[r][c] for r, c in enumerate(cols)) + count
            for r, c in enumerate(cols):
                if self.table[r][c] < target:
                    self.table[r][c] = target
        else:
            for r, c in enumerate(cols):
                self.table[r][c] += count
        self.total += count

    def estimate(self, item: object) -> int:
        return min(self.table[r][c] for r, c in enumerate(self._cols(item)))

    def merge(self, other: "CountMinSketch") -> None:
        """Add another sketch built with identical dimensions and seed (sketches of two streams = sketch of both)."""
        if (self.width, self.depth, self.seed) != (other.width, other.depth, other.seed):
            raise ValueError("can only merge sketches with the same width, depth and seed")
        if self.conservative or other.conservative:
            raise ValueError("conservative-update sketches cannot be merged without losing their guarantee")
        for r in range(self.depth):
            for c in range(self.width):
                self.table[r][c] += other.table[r][c]
        self.total += other.total

    def memory_bytes(self) -> int:
        return 8 * self.width * self.depth


class TopK:
    """Track the k most frequent items seen, using sketch estimates. O(log k) per event.
    Keeps a dict of candidates and a lazy min-heap of (estimate, item); stale heap entries are skipped."""

    def __init__(self, k: int, sketch: CountMinSketch) -> None:
        if k < 1:
            raise ValueError("k must be >= 1")
        self.k, self.sketch = k, sketch
        self.cand: dict[object, int] = {}
        self.heap: list[tuple[int, str, object]] = []

    def add(self, item: object, count: int = 1) -> None:
        self.sketch.add(item, count)
        est = self.sketch.estimate(item)
        if item in self.cand:
            self.cand[item] = est
            heapq.heappush(self.heap, (est, repr(item), item))
        elif len(self.cand) < self.k:
            self.cand[item] = est
            heapq.heappush(self.heap, (est, repr(item), item))
        else:
            while self.heap and self.cand.get(self.heap[0][2]) != self.heap[0][0]:
                heapq.heappop(self.heap)                      # drop stale entries
            low_est, _, low_item = self.heap[0]
            if est > low_est:
                heapq.heappop(self.heap)
                del self.cand[low_item]
                self.cand[item] = est
                heapq.heappush(self.heap, (est, repr(item), item))
        if len(self.heap) > 8 * self.k + 64:                  # compact lazily-deleted entries
            self.heap = [(e, repr(i), i) for i, e in self.cand.items()]
            heapq.heapify(self.heap)

    def top(self) -> list[tuple[object, int]]:
        return sorted(self.cand.items(), key=lambda kv: (-kv[1], repr(kv[0])))
