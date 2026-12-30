import random, time
from cityscape import brute_force, dp, two_pointers

rng = random.Random(5)
print(f"{'n':>8} {'brute O(n^2)':>14} {'DP O(n) space':>14} {'two pointers':>13}")
for n in (100, 1_000, 10_000, 100_000, 1_000_000):
    h = [rng.randint(0, 1000) for _ in range(n)]
    row = []
    answers = set()
    for f in (brute_force, dp, two_pointers):
        if f is brute_force and n > 10_000:
            row.append("skipped"); continue
        t = time.perf_counter(); a = f(h); row.append(f"{time.perf_counter()-t:.4f}s"); answers.add(a)
    assert len(answers) == 1
    print(f"{n:>8} {row[0]:>14} {row[1]:>14} {row[2]:>13}")
