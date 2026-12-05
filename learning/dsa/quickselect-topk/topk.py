"""Top-K most frequent words: naive sort vs heap vs randomized Quickselect.

    python topk.py file.txt -k 10
    python topk.py --benchmark
"""
from __future__ import annotations

import argparse
import heapq
import random
import re
import sys
import time
from collections import Counter
from typing import Sequence

Pair = tuple[str, int]


def count_words(text: str) -> Counter[str]:
    return Counter(re.findall(r"[a-z0-9']+", text.lower()))


def _key(pair: Pair) -> tuple[int, str]:
    """Ascending order == most frequent first. Word breaks ties, so keys are unique;
    this also avoids Lomuto's O(n^2) behaviour on many equal keys."""
    return (-pair[1], pair[0])


def top_k_sort(counts: dict[str, int], k: int) -> list[Pair]:
    """O(n log n) baseline."""
    return sorted(counts.items(), key=_key)[: max(k, 0)]


def top_k_heap(counts: dict[str, int], k: int) -> list[Pair]:
    """O(n log k); only needs a size-k heap, so it also works on streams."""
    return heapq.nsmallest(max(k, 0), counts.items(), key=_key)


def partition(arr: list[Pair], lo: int, hi: int, pivot_index: int) -> int:
    """Lomuto partition of arr[lo..hi] by _key around arr[pivot_index].

    Move the pivot to the end, sweep `store` forward over smaller items, then drop the pivot
    into `store`. Everything left of the returned index is smaller, everything right is larger.
    """
    arr[pivot_index], arr[hi] = arr[hi], arr[pivot_index]
    pivot = _key(arr[hi])
    store = lo
    for i in range(lo, hi):
        if _key(arr[i]) < pivot:
            arr[store], arr[i] = arr[i], arr[store]
            store += 1
    arr[store], arr[hi] = arr[hi], arr[store]
    return store


def quickselect(arr: list[Pair], k: int, rng: random.Random | None = None) -> None:
    """Rearrange arr in place so arr[:k] holds the k best items (unordered).

    Average O(n): after partitioning, recurse (iterate) into only the side that contains
    boundary k and ignore the other side's order. A random pivot makes the O(n^2) worst case
    (sorted or adversarial input) vanishingly unlikely.
    """
    rng = rng or random.Random()
    lo, hi = 0, len(arr) - 1
    while lo < hi:
        p = partition(arr, lo, hi, rng.randint(lo, hi))
        if p == k:
            return
        if p < k:
            lo = p + 1
        else:
            hi = p - 1


def top_k_quickselect(counts: dict[str, int], k: int, rng: random.Random | None = None) -> list[Pair]:
    if k <= 0:
        return []
    items = list(counts.items())
    if k >= len(items):
        return sorted(items, key=_key)
    quickselect(items, k, rng)
    return sorted(items[:k], key=_key)  # only k items left to order


def benchmark(n_words: int = 300_000, vocab: int = 100_000, k: int = 10, repeat: int = 3) -> list[tuple[str, float]]:
    rng = random.Random(1)
    words = [f"w{rng.randrange(vocab)}" for _ in range(n_words)]
    counts = Counter(words)
    print(f"{n_words} words, {len(counts)} distinct, k={k}")
    results = []
    for name, fn in (("sort + slice", top_k_sort), ("heap (nsmallest)", top_k_heap), ("quickselect", top_k_quickselect)):
        best = min(_timed(fn, counts, k) for _ in range(repeat))
        results.append((name, best))
    return results


def _timed(fn, counts, k) -> float:
    start = time.perf_counter()
    fn(counts, k)
    return time.perf_counter() - start


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file", nargs="?")
    ap.add_argument("-k", type=int, default=10)
    ap.add_argument("--benchmark", action="store_true")
    args = ap.parse_args(argv)
    if args.benchmark:
        res = benchmark()
        print(f"{'method':<20}{'best of 3 (ms)':>16}")
        for name, secs in res:
            print(f"{name:<20}{secs * 1000:>16.2f}")
        return 0
    if not args.file:
        ap.error("provide a file or --benchmark")
    with open(args.file, encoding="utf-8", errors="replace") as fh:
        counts = count_words(fh.read())
    for word, n in top_k_quickselect(counts, args.k):
        print(f"{n:>8}  {word}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
