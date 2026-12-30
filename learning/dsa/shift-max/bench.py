import random, time
from shiftmax import Job, schedule

rng = random.Random(3)
print(f"{'jobs':>9} {'seconds':>9}")
for n in (1_000, 10_000, 100_000, 400_000):
    jobs = [Job(s := rng.uniform(0, n), s + rng.uniform(0.5, 20), rng.randint(1, 100)) for _ in range(n)]
    t = time.perf_counter(); schedule(jobs); print(f"{n:>9} {time.perf_counter()-t:>9.3f}")
