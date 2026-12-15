import random
import time

from leaderboard import BruteLeaderboard, Fenwick, Leaderboard

N = 100_000
rng = random.Random(1)
arr = [rng.randint(0, 100) for _ in range(N)]

t = time.perf_counter(); f = Fenwick.from_values(arr); build = time.perf_counter() - t
qs = [rng.randint(1, N) for _ in range(200)]
t = time.perf_counter(); [sum(arr[:q]) for q in qs]; brute = (time.perf_counter() - t) / len(qs)
t = time.perf_counter(); [f.prefix(q) for q in qs]; fast = (time.perf_counter() - t) / len(qs)
print(f"prefix sum over {N:,} elements: brute {brute*1e3:.3f} ms/query, Fenwick {fast*1e6:.2f} us/query ({brute/fast:,.0f}x); O(n) build {build*1e3:.0f} ms")

for n_players in (1_000, 10_000):
    lb, br = Leaderboard(1_000_000), BruteLeaderboard()
    for i in range(n_players):
        s = rng.randint(0, 1_000_000); lb.set_score(f"p{i}", s); br.set_score(f"p{i}", s)
    ranks = [rng.randint(0, n_players) for _ in range(100)]
    t = time.perf_counter(); [lb.total_below_rank(r) for r in ranks]; a = (time.perf_counter() - t) / 100
    t = time.perf_counter(); [br.total_below_rank(r) for r in ranks]; b = (time.perf_counter() - t) / 100
    ups = [(f"p{rng.randrange(n_players)}", rng.randint(0, 1_000_000)) for _ in range(2000)]
    t = time.perf_counter(); [lb.set_score(p, s) for p, s in ups]; u = (time.perf_counter() - t) / len(ups)
    print(f"{n_players:>6,} players: total_below_rank Fenwick {a*1e6:.1f} us vs sort-based {b*1e6:.0f} us; set_score {u*1e6:.1f} us")
