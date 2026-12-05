import random
import time

from capacity import min_capacity, min_capacity_brute

rng = random.Random(1)
w = [rng.randint(1, 50) for _ in range(2_000)]
for name, fn in [("binary search", min_capacity), ("brute force", min_capacity_brute)]:
    t = time.perf_counter()
    ans = fn(w, 20)
    print(f"{name:14}{ans:>9}  {time.perf_counter() - t:7.3f}s")
