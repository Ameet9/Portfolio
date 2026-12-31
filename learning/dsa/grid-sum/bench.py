import random
import time

from gridsum import Fenwick2D, NaiveGrid

R = C = 500
rng = random.Random(3)
g = [[rng.randint(0, 9) for _ in range(C)] for _ in range(R)]
ops = []
for _ in range(2000):
    if rng.random() < 0.5:
        ops.append(("s", rng.randrange(R), rng.randrange(C), rng.randint(0, 9)))
    else:
        r1, r2 = sorted((rng.randrange(R), rng.randrange(R))); c1, c2 = sorted((rng.randrange(C), rng.randrange(C)))
        ops.append(("q", r1, c1, r2, c2))


def run(s):
    out = []
    t = time.perf_counter()
    for o in ops:
        if o[0] == "s":
            s.set(*o[1:])
        else:
            out.append(s.rect_sum(*o[1:]))
    return time.perf_counter() - t, out


tf, of = run(Fenwick2D.from_grid(g))
tn, on = run(NaiveGrid(g))
assert of == on
print(f"{R}x{C}, {len(ops)} mixed ops: Fenwick {tf*1000:.0f} ms, naive scan {tn*1000:.0f} ms ({tn/tf:.0f}x), answers identical")
