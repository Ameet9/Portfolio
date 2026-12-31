"""Compare HLL against an exact set: memory and error. Run: python bench.py"""
import sys
import time

from guesscount import HyperLogLog

for n in (10_000, 100_000, 1_000_000):
    h = HyperLogLog(12)
    exact = set()
    t0 = time.perf_counter()
    for i in range(n):
        s = f"user-{i}"
        h.add(s)
        exact.add(s)
    est = h.count()
    set_bytes = sys.getsizeof(exact) + sum(sys.getsizeof(x) for x in exact)
    print(f"n={n:>9,}  estimate={est:>11,.0f}  error={abs(est-n)/n:6.2%}  HLL={h.m} registers (~{h.m} B at 1 B each)  exact set ~{set_bytes/1e6:6.1f} MB  [{time.perf_counter()-t0:.1f}s]")
