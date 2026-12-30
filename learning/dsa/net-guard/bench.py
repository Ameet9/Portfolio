"""Tarjan (one DFS) vs brute force (remove each edge, re-check connectivity).   python bench.py"""
import random
import time

from netguard import analyze, brute_articulation_points, brute_bridges, norm


def graph(n, m, seed=0):
    r = random.Random(seed)
    edges = [(i, r.randrange(i)) for i in range(1, n)]          # a random tree keeps it connected
    edges += [(r.randrange(n), r.randrange(n)) for _ in range(m - (n - 1))]
    return edges


for n, m in ((100, 150), (400, 600), (1600, 2400)):
    e = graph(n, m)
    t = time.perf_counter(); b, c = analyze(e); fast = time.perf_counter() - t
    t = time.perf_counter(); bb = brute_bridges(e); cc = brute_articulation_points(e); slow = time.perf_counter() - t
    ok = norm(b) == norm(bb) and c == cc
    print(f"V={n:>5} E={m:>5}  tarjan {fast*1e3:8.2f} ms   brute {slow*1e3:10.1f} ms   ({slow/fast:6.0f}x)  agree={ok}  bridges={len(b)} cut={len(c)}")
