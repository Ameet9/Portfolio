"""Interval tree vs brute-force scan. Run: python bench.py"""
import random
import time

from overlaphawk import IntervalTree


def main() -> None:
    rng = random.Random(1)
    print(f"{'n':>8} {'build s':>8} {'brute any us':>13} {'tree any us':>12} {'brute all us':>13} {'tree all us':>12} (avg k)")
    for n in (1_000, 10_000, 100_000):
        items = []
        for _ in range(n):
            lo = rng.randint(0, 10_000_000)
            items.append((lo, lo + rng.randint(0, 200)))
        t0 = time.perf_counter()
        t = IntervalTree(seed=1)
        for i in items:
            t.insert(*i)
        build = time.perf_counter() - t0
        qs = []
        for _ in range(200):
            lo = rng.randint(0, 10_000_000)
            qs.append((lo, lo + rng.randint(0, 200)))

        def timeit(f):
            t0 = time.perf_counter()
            for q in qs:
                f(*q)
            return (time.perf_counter() - t0) / len(qs) * 1e6

        brute_any = timeit(lambda lo, hi: next((i for i in items if i[0] <= hi and lo <= i[1]), None))   # early exit; MISSES scan everything
        tree_any = timeit(t.any_overlap)
        brute_all = timeit(lambda lo, hi: [i for i in items if i[0] <= hi and lo <= i[1]])
        tree_all = timeit(t.all_overlaps)
        k = sum(len(t.all_overlaps(*q)) for q in qs) / len(qs)
        print(f"{n:>8} {build:>8.2f} {brute_any:>13.1f} {tree_any:>12.1f} {brute_all:>13.1f} {tree_all:>12.1f} ({k:.2f})")


if __name__ == "__main__":
    main()
