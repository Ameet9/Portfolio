"""Timing on random text (alphabet 4) and the adversarial all-'a' string. Sizes are capped per algorithm so
the script finishes: brute force is O(n^3), expand-around-center O(n^2) in the worst case."""
import random
import time

from palindromes import brute_force, expand_around_center, manacher, manacher_radii

CAPS = {"random": {"brute": 400, "expand": 100_000, "manacher": 1_000_000},
        "all-a": {"brute": 200, "expand": 4_000, "manacher": 1_000_000}}
SIZES = [100, 1_000, 10_000, 100_000, 1_000_000]
rng = random.Random(1)


def timed(fn, s):
    t = time.perf_counter(); out = fn(s); return time.perf_counter() - t, out


for kind in ("random", "all-a"):
    print(f"\n{kind} text (ms; '-' = not run, would take too long)")
    print(f"{'n':>9} {'brute':>10} {'expand':>10} {'manacher':>10}   manacher steps / n")
    for n in SIZES:
        s = "a" * n if kind == "all-a" else "".join(rng.choice("abcd") for _ in range(n))
        cells, ref = [], None
        for name, fn in (("brute", brute_force), ("expand", expand_around_center), ("manacher", manacher)):
            if n > CAPS[kind][name]:
                cells.append(f"{'-':>10}"); continue
            dt, out = timed(fn, s)
            assert ref is None or out == ref
            ref = out
            cells.append(f"{dt * 1000:>10.1f}")
        st = {}; manacher_radii(s, stats=st)
        print(f"{n:>9} {' '.join(cells)}   {st['expansions'] / n:.2f}")
