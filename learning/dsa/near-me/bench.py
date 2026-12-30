"""KD-tree vs brute force for k=5 nearest in 2-D. Run: python bench.py"""
import random
import time

from nearme import KDTree, brute_nearest

rng = random.Random(1)
print(f"{'n':>8} {'build s':>8} {'brute ms/q':>11} {'kdtree ms/q':>12} {'speedup':>8} {'avg nodes visited':>18}")
for n in (1_000, 10_000, 100_000):
    items = [((rng.uniform(0, 1000), rng.uniform(0, 1000)), i) for i in range(n)]
    t0 = time.perf_counter(); t = KDTree(items); build = time.perf_counter() - t0
    qs = [(rng.uniform(0, 1000), rng.uniform(0, 1000)) for _ in range(100)]
    t0 = time.perf_counter()
    for q in qs: brute_nearest(items, q, 5)
    b = (time.perf_counter() - t0) / len(qs) * 1000
    t0 = time.perf_counter(); vis = 0
    for q in qs:
        t.nearest(q, 5); vis += t.visited
    k = (time.perf_counter() - t0) / len(qs) * 1000
    print(f"{n:>8} {build:>8.2f} {b:>11.3f} {k:>12.3f} {b / k:>7.0f}x {vis / len(qs):>18.0f}")
# the known weakness: high dimensions
print("\n10,000 random points, k=5, by dimension (fraction of nodes visited per query):")
for d in (2, 3, 8, 16):
    items = [(tuple(rng.random() for _ in range(d)), i) for i in range(10_000)]
    t = KDTree(items); vis = 0
    for _ in range(50):
        t.nearest(tuple(rng.random() for _ in range(d)), 5); vis += t.visited
    print(f"  d={d:<3} {vis / 50 / 10_000:6.1%}")
