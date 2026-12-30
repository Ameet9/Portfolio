"""Floyd-Warshall O(V^3) vs Dijkstra from every source O(V*E log V).   python bench.py"""
import random
import time

from floyd import dijkstra_all_pairs, floyd_warshall


def graph(n, density, seed=1):
    r = random.Random(seed)
    return [(u, v, r.randint(1, 50)) for u in range(n) for v in range(n) if u != v and r.random() < density]


print(f"{'V':>5} {'E':>8} {'density':>8}   {'Floyd-W':>10}   {'Dijkstra xV':>12}   winner")
for n, dens in ((100, 0.03), (100, 0.5), (200, 0.02), (200, 0.5), (300, 0.02)):
    e = graph(n, dens)
    t = time.perf_counter(); a = floyd_warshall(n, e).dist; fw = time.perf_counter() - t
    t = time.perf_counter(); b = dijkstra_all_pairs(n, e); dj = time.perf_counter() - t
    assert a == b
    print(f"{n:>5} {len(e):>8} {dens:>8.2f}   {fw*1e3:>8.0f}ms   {dj*1e3:>10.0f}ms   {'Floyd-W' if fw < dj else 'Dijkstra'} ({max(fw,dj)/min(fw,dj):.1f}x)")
