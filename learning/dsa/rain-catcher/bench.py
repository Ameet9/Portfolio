import random
import time

from rain import brute, mono_stack, prefix_suffix, two_pointer

rng = random.Random(0)
print(f"{'n':>8}{'brute':>12}{'prefix/suffix':>15}{'two-pointer':>13}{'stack':>10}   all agree")
for n in (1_000, 10_000, 100_000):
    h = [rng.randint(0, 1000) for _ in range(n)]
    row, answers = [], set()
    for f in (brute, prefix_suffix, two_pointer, mono_stack):
        if f is brute and n > 10_000:
            row.append(None); continue        # O(n^2) at 100k bars would take hours
        t = time.perf_counter(); answers.add(f(h)); row.append(time.perf_counter() - t)
    cell = lambda v, w: f"{'skipped':>{w}}" if v is None else f"{v:>{w}.4f}"
    print(f"{n:>8}{cell(row[0],12)}{cell(row[1],15)}{cell(row[2],13)}{cell(row[3],10)}   {len(answers) == 1}")
