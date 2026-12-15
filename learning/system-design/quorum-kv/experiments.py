"""The three experiments from the brief, plus availability under node failure and the staleness window.  python experiments.py"""
import random
import statistics

from quorumkv import Cluster, QuorumNotReached

# 5 nodes; node 4 sits in a slower rack (a realistic tail)
PARAMS = [dict(base_ms=5, jitter_ms=3)] * 4 + [dict(base_ms=25, jitter_ms=10)]


def pct(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(p * len(xs)))]


def run(n, w, r, ops=3000, dead=(), gap_ms=0.0, read_repair=False, seed=7):
    """Each op: write a fresh version of a random key, wait `gap_ms`, read it back. Stale = the read missed an acked write."""
    c = Cluster(5, seed=seed, node_params=PARAMS, read_repair=read_repair)
    c.kill(*dead)
    rng = random.Random(seed)
    wl, rl, stale, w_ok, r_ok, reads = [], [], 0, 0, 0, 0
    latest = {}
    for i in range(ops):
        key = f"k{rng.randrange(40)}"
        try:
            res = c.put(key, f"v{i}", n, w)
            w_ok += 1; wl.append(res.latency_ms); latest[key] = (res.timestamp, f"v{i}")
        except QuorumNotReached:
            continue
        c.advance(gap_ms)
        try:
            rd = c.get(key, n, r)
            r_ok += 1; rl.append(rd.latency_ms); reads += 1
            if rd.timestamp is None or rd.timestamp < latest[key][0]:
                stale += 1
        except QuorumNotReached:
            pass
    return dict(w50=pct(wl, .5) if wl else float("nan"), w99=pct(wl, .99) if wl else float("nan"),
                r50=pct(rl, .5) if rl else float("nan"), r99=pct(rl, .99) if rl else float("nan"),
                stale=stale / reads if reads else float("nan"), w_ok=w_ok / ops, r_ok=r_ok / max(w_ok, 1))


print("Experiment 1: consistency vs latency (read issued right after the write is acknowledged; 3000 ops)")
print(f"{'config':<26}{'W+R>N':>6} {'write p50/p99':>15} {'read p50/p99':>15} {'stale reads':>12}")
for label, (n, w, r) in {"(a) strong   N5 W3 R3": (5, 3, 3), "(b) eventual N5 W1 R1": (5, 1, 1),
                         "(c) balanced N3 W2 R2": (3, 2, 2), "    all-in   N5 W5 R1": (5, 5, 1), "    all-in   N5 W1 R5": (5, 1, 5)}.items():
    m = run(n, w, r)
    print(f"{label:<26}{'yes' if w + r > n else 'NO':>6} {m['w50']:>7.1f}/{m['w99']:<7.1f} {m['r50']:>7.1f}/{m['r99']:<7.1f} {m['stale']:>11.1%}")

print("\nExperiment 2: availability when nodes die (share of operations that succeeded; N=5 unless noted)")
print(f"{'config':<24}" + "".join(f"{f'{d} dead':>14}" for d in (0, 1, 2, 3)))
for label, (n, w, r) in {"W3 R3": (5, 3, 3), "W1 R1": (5, 1, 1), "W5 R1": (5, 5, 1), "W2 R2 (N3)": (3, 2, 2)}.items():
    cells = []
    for d in (0, 1, 2, 3):
        m = run(n, w, r, ops=1500, dead=tuple(range(d)))
        cells.append(f"w {m['w_ok']:>4.0%} r {m['r_ok']:>4.0%}")
    print(f"{label:<24}" + "".join(f"{x:>14}" for x in cells))

print("\nExperiment 3: how long is the stale window for N5 W1 R1? (stale reads vs delay between write and read)")
print(f"{'delay':>8} {'stale reads':>12}")
for gap in (0, 2, 5, 10, 20, 40, 100):
    print(f"{gap:>6}ms {run(5, 1, 1, gap_ms=gap)['stale']:>12.1%}")
