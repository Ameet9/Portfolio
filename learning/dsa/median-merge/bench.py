"""Merge-and-scan O(m+n) vs partition binary search O(log min(m,n)).   python bench.py"""
import random
import time

from medianmerge import median_bruteforce, median_sorted_arrays

rnd = random.Random(0)
print(f"{'m = n':>10}   {'merge-scan':>12}   {'partition':>12}   {'validated':>12}   same answer")
for size in (1_000, 100_000, 2_000_000):
    a = sorted(rnd.random() for _ in range(size)); b = sorted(rnd.random() for _ in range(size))
    t = time.perf_counter(); x = median_bruteforce(a, b); slow = time.perf_counter() - t
    t = time.perf_counter()
    for _ in range(1000):
        y = median_sorted_arrays(a, b, validate=False)
    fast = (time.perf_counter() - t) / 1000
    t = time.perf_counter(); z = median_sorted_arrays(a, b); checked = time.perf_counter() - t
    print(f"{size:>10,}   {slow*1e3:>9.1f} ms   {fast*1e6:>9.1f} us   {checked*1e3:>9.1f} ms   {x == y == z}")
print("partition = validate=False (true O(log min)); validated = default, which scans both inputs first")
