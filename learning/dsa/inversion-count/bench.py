"""Brute force O(n^2) vs merge-sort counting O(n log n). Run: python bench.py"""
import random
import time

from inversioncount import brute_force, count_inversions, fenwick_count

rng = random.Random(1)
print(f"{'n':>9} {'brute s':>9} {'merge s':>9} {'fenwick s':>10} {'brute/merge':>12}")
for n in (100, 1_000, 5_000, 10_000, 100_000, 1_000_000):
    a = [rng.random() for _ in range(n)]
    row = []
    for f in (brute_force, count_inversions, fenwick_count):
        if f is brute_force and n > 10_000:
            row.append(None); continue
        t0 = time.perf_counter(); r = f(a); row.append(time.perf_counter() - t0)
    ratio = f"{row[0] / row[1]:>11.0f}x" if row[0] else "           -"
    print(f"{n:>9} {('%.3f' % row[0]) if row[0] else '-':>9} {row[1]:>9.3f} {row[2]:>10.3f} {ratio}")
