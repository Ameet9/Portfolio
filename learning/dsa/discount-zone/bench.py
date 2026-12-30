"""Segment tree (lazy) vs naive list for mixed range-add / range-sum. Run: python bench.py"""
import random
import time

from discountzone import DiscountZone, Naive


def run(cls, n, ops, seed=1):
    rng = random.Random(seed)
    s = cls([rng.randint(0, 100) for _ in range(n)])
    t0 = time.perf_counter()
    acc = 0
    for _ in range(ops):
        l = rng.randrange(n)
        r = rng.randrange(l, n)
        if rng.random() < 0.5:
            s.range_add(l, r, rng.randint(-5, 5))
        else:
            acc += s.range_sum(l, r)
    return time.perf_counter() - t0, acc


print(f"{'n':>8} {'ops':>6} {'naive s':>9} {'segtree s':>10} {'speedup':>8}")
for n, ops in ((1_000, 2_000), (10_000, 2_000), (100_000, 500)):
    a, x = run(Naive, n, ops)
    b, y = run(DiscountZone, n, ops)
    assert x == y, "implementations disagree"
    print(f"{n:>8} {ops:>6} {a:>9.3f} {b:>10.3f} {a / b:>7.1f}x")
