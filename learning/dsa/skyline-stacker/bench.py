import random
import time

from skyline import stack_fast, stack_quadratic

rng = random.Random(42)
print(f"{'n':>7}{'O(n^2) s':>12}{'O(n log n) s':>14}{'same length':>13}")
for n in (100, 1_000, 10_000):
    boxes = [(rng.randint(1, 10 * n), rng.randint(1, 100)) for _ in range(n)]
    t = time.perf_counter(); a = stack_quadratic(boxes); tq = time.perf_counter() - t
    t = time.perf_counter(); b = stack_fast(boxes); tf = time.perf_counter() - t
    print(f"{n:>7}{tq:>12.4f}{tf:>14.5f}{str(len(a) == len(b)):>13}")
