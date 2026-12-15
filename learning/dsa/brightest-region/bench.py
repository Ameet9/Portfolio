"""Brute force O(R^2 C^2) vs Kadane-based O(R^2 C), and the transpose trick on tall matrices."""
import random
import time

from kadane import _max_submatrix_wide, brute_force_2d, max_submatrix


def t(fn, *a):
    s = time.perf_counter(); r = fn(*a); return r, time.perf_counter() - s


rng = random.Random(1)
print("square n x n: brute force vs 2D Kadane")
for n in (10, 20, 30, 40):
    m = [[rng.randint(-9, 9) for _ in range(n)] for _ in range(n)]
    b, tb = t(brute_force_2d, m); k, tk = t(max_submatrix, m)
    assert b == k[0]
    print(f"  n={n:3d}  brute {tb * 1000:9.1f} ms   kadane {tk * 1000:7.1f} ms   ({tb / tk:5.1f}x)")

print("tall 400 x 20 matrix: loop over the larger side vs the smaller side")
m = [[rng.randint(-9, 9) for _ in range(20)] for _ in range(400)]
_, slow = t(_max_submatrix_wide, m, 400, 20)          # forces the (top,bottom) pairs over 400 rows
r, fast = t(max_submatrix, m)                         # transposes: pairs over 20 columns
print(f"  pairs over 400 rows {slow * 1000:7.1f} ms   transposed (pairs over 20) {fast * 1000:6.1f} ms   ({slow / fast:.1f}x)")
