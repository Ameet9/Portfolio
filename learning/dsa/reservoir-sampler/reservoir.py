"""Reservoir sampling: a uniform random sample of k items from a stream of unknown length, in one pass, O(k) memory.

  naive_sample(items, k)      knows n up front (the "cheating" baseline)
  reservoir_sample_one(it)    Algorithm R for k = 1
  reservoir_sample(it, k)     Algorithm R
  weighted_reservoir_sample   Algorithm A-Res (Efraimidis-Spirakis): item i gets key u_i ** (1 / w_i); keep the k largest keys
  Reservoir                   incremental object: feed it items as they arrive, ask for the sample at any time
"""
from __future__ import annotations

import heapq
import math
import random
from typing import Iterable, Iterator, TypeVar

T = TypeVar("T")


def naive_sample(items: list[T], k: int, rng: random.Random | None = None) -> list[T]:
    """Needs the whole list (so it knows n). Included as the baseline the streaming version replaces."""
    _check_k(k)
    r = rng or random
    return [items[i] for i in sorted(r.sample(range(len(items)), min(k, len(items))))]


def reservoir_sample_one(stream: Iterable[T], rng: random.Random | None = None) -> T | None:
    """Item i (1-indexed) replaces the current pick with probability 1/i, so every item ends up chosen with probability 1/n:
    P(item j survives) = 1/j * (1 - 1/(j+1)) * ... * (1 - 1/n) = 1/j * j/n = 1/n."""
    r = rng or random
    pick: T | None = None
    for i, x in enumerate(stream, start=1):
        if r.randrange(i) == 0:                         # probability 1/i
            pick = x
    return pick


class Reservoir:
    """Algorithm R. Memory is O(k) however long the stream is."""

    def __init__(self, k: int, rng: random.Random | None = None) -> None:
        _check_k(k)
        self.k, self.seen = k, 0
        self._rng = rng or random.Random()
        self._items: list = []

    def add(self, item) -> None:
        self.seen += 1
        if len(self._items) < self.k:                   # fill phase: the first k items go straight in
            self._items.append(item)
            return
        j = self._rng.randrange(self.seen)              # uniform in [0, seen)
        if j < self.k:                                  # with probability k/seen the newcomer takes slot j
            self._items[j] = item                       # (slot j uniform in 0..k-1 => every held item is equally likely to be evicted)

    def extend(self, items: Iterable) -> None:
        for x in items:
            self.add(x)

    def sample(self) -> list:
        return list(self._items)


def reservoir_sample(stream: Iterable[T], k: int, rng: random.Random | None = None) -> list[T]:
    res = Reservoir(k, rng)
    res.extend(stream)
    return res.sample()


def weighted_reservoir_sample(stream: Iterable[tuple[T, float]], k: int, rng: random.Random | None = None) -> list[T]:
    """Algorithm A-Res over (item, weight) pairs. Each item gets key = u ** (1/weight), u ~ U(0,1); keep the k largest keys
    in a min-heap of size k. Heavier items tend to get keys near 1, so they survive more often. Weights must be > 0.
    (It samples WITHOUT replacement, where the chance of being picked first is proportional to weight.)"""
    _check_k(k)
    r = rng or random
    heap: list[tuple[float, int, T]] = []               # (key, tiebreak, item): the tiebreak stops heapq comparing items
    for n, (item, w) in enumerate(stream):
        if not (isinstance(w, (int, float)) and math.isfinite(w) and w > 0):
            raise ValueError(f"weight must be a positive finite number, got {w!r}")
        key = math.log(1.0 - r.random()) / w            # log-space version of u ** (1/w): same ordering, no underflow for tiny weights
        if len(heap) < k:
            heapq.heappush(heap, (key, n, item))
        elif key > heap[0][0]:
            heapq.heapreplace(heap, (key, n, item))
    return [item for _, _, item in sorted(heap, key=lambda t: t[1])]


def event_stream(n: int | None = None, seed: int = 0) -> Iterator[dict]:
    """Fake log events, forever (n=None) or n of them. A generator: nothing is ever held in memory."""
    rng = random.Random(seed)
    levels = ("INFO", "INFO", "INFO", "INFO", "WARN", "ERROR")
    i = 0
    while n is None or i < n:
        yield {"id": i, "level": rng.choice(levels), "user": f"user-{rng.randrange(1000)}"}
        i += 1


def _check_k(k: int) -> None:
    if isinstance(k, bool) or not isinstance(k, int) or k < 1:
        raise ValueError(f"k must be a positive integer, got {k!r}")
