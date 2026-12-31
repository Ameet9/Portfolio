import random, time
from chainoptimizer import min_cost_brute, min_cost_memo, min_cost, naive_left_to_right_cost, parenthesize
print("worked example 10x30, 30x5, 5x60:", parenthesize([10, 30, 5, 60]), min_cost([10, 30, 5, 60]), "(left-to-right would be", naive_left_to_right_cost([10, 30, 5, 60]), ")")
rng = random.Random(3)
print(f"{'n':>3} {'brute':>10} {'memo':>9} {'table':>9}")
for n in (10, 13, 15, 17, 20, 100, 200):
    dims = [rng.randint(5, 100) for _ in range(n + 1)]
    row = []
    for f in (min_cost_brute, min_cost_memo, min_cost):
        if f is min_cost_brute and n > 17: row.append(None); continue
        t = time.perf_counter(); v = f(dims); row.append(time.perf_counter() - t)
    print(f"{n:>3} " + " ".join(f"{x:>10.4f}" if x is not None else f"{'(skipped)':>10}" for x in row))
