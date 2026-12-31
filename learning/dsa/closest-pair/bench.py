import random, time
from closestpair import closest_pair, closest_pair_brute, Stats
rng = random.Random(1)
print(f"{'n':>7} {'brute s':>9} {'d&c s':>9}  same distance  max strip lookahead")
for n in (100, 1000, 10000):
    pts = [(rng.uniform(0, 1e6), rng.uniform(0, 1e6)) for _ in range(n)]
    t = time.perf_counter(); b = closest_pair_brute(pts) if n <= 10000 else None; tb = time.perf_counter() - t
    st = Stats(); t = time.perf_counter(); c = closest_pair(pts, st); tc = time.perf_counter() - t
    print(f"{n:>7} {tb:>9.4f} {tc:>9.4f}  {abs(b[0]-c[0]) < 1e-9!s:>13}  {st.max_lookahead}")
pts = [(rng.uniform(0, 1e6), rng.uniform(0, 1e6)) for _ in range(200000)]
st = Stats(); t = time.perf_counter(); closest_pair(pts, st); print(f"n=200000 d&c only: {time.perf_counter()-t:.2f}s, max lookahead {st.max_lookahead}")
