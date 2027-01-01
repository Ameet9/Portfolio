"""Matchmaking workload: N players, then ROUNDS of (join, leave, rank of a player, median, p90).
Compares the Treap with a sorted list kept with bisect.insort. Prints timings; asserts nothing."""
import bisect
import random
import sys
import time

from treap import Treap


def workload(n, rounds, seed=1):
    rng = random.Random(seed)
    base = [rng.randint(0, 10**6) for _ in range(n)]
    ops = [(rng.randint(0, 10**6), rng.randrange(n)) for _ in range(rounds)]
    return base, ops


def run_treap(base, ops):
    t = Treap(1)
    t0 = time.perf_counter()
    for v in base:
        t.insert(v)
    built = time.perf_counter() - t0
    live = list(base)
    t0 = time.perf_counter()
    acc = 0
    for new, idx in ops:
        t.insert(new)
        leave = live[idx]
        live[idx] = new
        t.delete(leave)
        acc += t.rank(live[idx]) + t.median() + t.percentile(90)
    return built, time.perf_counter() - t0, acc


def run_list(base, ops):
    s = []
    t0 = time.perf_counter()
    for v in base:
        bisect.insort(s, v)
    built = time.perf_counter() - t0
    live = list(base)
    t0 = time.perf_counter()
    acc = 0
    for new, idx in ops:
        bisect.insort(s, new)
        leave = live[idx]
        live[idx] = new
        del s[bisect.bisect_left(s, leave)]
        n = len(s)
        acc += bisect.bisect_right(s, live[idx]) + s[(n + 1) // 2 - 1] + s[-(-90 * n // 100) - 1]
    return built, time.perf_counter() - t0, acc


if __name__ == "__main__":
    for n, rounds in [(5000, 5000), (100_000, 20_000), (1_000_000, 20_000)]:
        base, ops = workload(n, rounds)
        tb, tq, ta = run_treap(base, ops)
        lb, lq, la = run_list(base, ops)
        assert ta == la, "treap and list disagree"
        print(f"n={n:>9,} rounds={rounds:,}: treap build {tb:6.2f}s ops {tq:6.2f}s | sorted list build {lb:6.2f}s ops {lq:6.2f}s")
