import random, time
from netlay import prim_heap, prim_dense

def graph(rng, n, m):
    e = [(i, rng.randrange(i), rng.random()) for i in range(1, n)]
    e += [(rng.randrange(n), rng.randrange(n), rng.random()) for _ in range(m - (n - 1))]
    return e

rng = random.Random(2)
print(f"{'nodes':>6} {'edges':>9} {'heap s':>8} {'dense s':>8}")
for n, m in [(2000, 6000), (2000, 200_000), (2000, 1_900_000), (6000, 18_000)]:
    e = graph(rng, n, m)
    row = [n, m]
    for fn in (prim_heap, prim_dense):
        if fn is prim_dense and n > 3000:
            row.append(float("nan")); continue
        t = time.perf_counter(); fn(n, e); row.append(time.perf_counter() - t)
    print(f"{row[0]:>6} {row[1]:>9} {row[2]:>8.3f} {row[3]:>8.3f}")
