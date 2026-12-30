import random, time
from circuitscout import brute_force_groups, circular_groups

for n, deg in ((300, 2), (1000, 2), (3000, 2)):
    rng = random.Random(1)
    g = {f"n{i}": [f"n{rng.randrange(n)}" for _ in range(deg)] for i in range(n)}
    t = time.perf_counter(); a = circular_groups(g); ta = time.perf_counter() - t
    row = f"n={n:>5} edges={n*deg:>6}  tarjan {ta*1000:8.1f} ms  groups={len(a)}"
    if n <= 1000:
        t = time.perf_counter(); b = brute_force_groups(g); tb = time.perf_counter() - t
        row += f"  brute {tb*1000:9.1f} ms  x{tb/ta:6.0f}  same={a == b}"
    print(row)
n = 200_000
g = {f"n{i}": [f"n{(i * 7 + 1) % n}", f"n{(i * 13 + 5) % n}"] for i in range(n)}
t = time.perf_counter(); r = circular_groups(g); print(f"n={n} edges={2*n}: tarjan {time.perf_counter()-t:.2f} s, groups={len(r)}, largest={len(r[0]) if r else 0}")
