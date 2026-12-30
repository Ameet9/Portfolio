import random, time
from taskmatcher import max_matching

def greedy(nw, nt, can_do):
    used, n = set(), 0
    for ts in can_do:
        for t in ts:
            if t not in used:
                used.add(t); n += 1; break
    return n

rng = random.Random(4)
print(f"{'n':>6} {'deg':>4} {'greedy':>7} {'kuhn':>7} {'kuhn s':>8}")
for n, deg in [(500, 3), (2000, 3), (2000, 8), (5000, 4)]:
    can_do = [rng.sample(range(n), deg) for _ in range(n)]
    g = greedy(n, n, can_do)
    t = time.perf_counter(); k = len(max_matching(n, n, can_do)); dt = time.perf_counter() - t
    print(f"{n:>6} {deg:>4} {g:>7} {k:>7} {dt:>8.3f}")
