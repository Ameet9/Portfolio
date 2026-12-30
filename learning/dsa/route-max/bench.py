import random, time
from routemax import brute_force, euclidean_matrix, held_karp, nearest_neighbour

rng = random.Random(7)
print(f"{'n':>3} {'held-karp':>11} {'brute force':>13} {'NN heuristic gap':>17}")
for n in (6, 8, 9, 10, 12, 14, 15, 16):
    d = euclidean_matrix([(rng.random(), rng.random()) for _ in range(n)])
    t = time.perf_counter(); opt, _ = held_karp(d); th = time.perf_counter() - t
    bf = "-"
    if n <= 10:
        t = time.perf_counter(); b, _ = brute_force(d); bf = f"{time.perf_counter()-t:9.3f} s"; assert abs(b - opt) < 1e-9
    nn, _ = nearest_neighbour(d)
    print(f"{n:>3} {th:>9.3f} s {bf:>13} {100*(nn/opt-1):>15.1f} %")
