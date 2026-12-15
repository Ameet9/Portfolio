"""Run one scripted workload against all three strategies and print the comparison."""
from __future__ import annotations

import argparse
import random
import time

from cachelab import CacheAside, MiniRedis, SlowDB, WriteBehind, WriteThrough


def make_workload(n_ops: int, n_keys: int, seed: int) -> list[tuple[str, str, str]]:
    """80% reads / 20% writes; the first 20% of keys receive 80% of traffic."""
    rng = random.Random(seed)
    hot = max(1, n_keys // 5)
    ops = []
    for i in range(n_ops):
        key = f"k{rng.randrange(hot) if rng.random() < 0.8 else rng.randrange(hot, n_keys)}"
        ops.append(("w", key, f"v{i}") if rng.random() < 0.2 else ("r", key, ""))
    return ops


def staleness_probe(strategy, db: SlowDB, poll_s: float = 0.01, limit_s: float = 5.0) -> float:
    """Seconds after write() returns until a *different* reader (hitting the DB directly) sees it."""
    marker = f"probe-{time.monotonic_ns()}"
    strategy.write("probe", marker)
    start = time.perf_counter()
    while db.peek("probe") != marker:
        if time.perf_counter() - start > limit_s:
            return float("inf")
        time.sleep(poll_s)
    return time.perf_counter() - start


def run(strategy_cls, ops, latency_s: float, flush_s: float) -> dict:
    db, cache = SlowDB(latency_s), MiniRedis()
    s = WriteBehind(db, cache, flush_s) if strategy_cls is WriteBehind else strategy_cls(db, cache)
    read_t = write_t = 0.0
    n_r = n_w = 0
    for op, key, val in ops:
        t = time.perf_counter()
        if op == "r":
            s.read(key)
            read_t += time.perf_counter() - t
            n_r += 1
        else:
            s.write(key, val)
            write_t += time.perf_counter() - t
            n_w += 1
    total = read_t + write_t
    stale = staleness_probe(s, db)
    lost = 0
    if isinstance(s, WriteBehind):           # burst of 10 acknowledged writes, then kill -9
        for i in range(10):
            s.write(f"burst{i}", "x")
        lost = s.crash()
    s.close()
    return dict(name=s.name, total=total, avg_read=read_t / n_r * 1000, avg_write=write_t / n_w * 1000,
                db_reads=db.reads, db_writes=db.write_calls, stale=stale, lost=lost)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--ops", type=int, default=200)
    p.add_argument("--keys", type=int, default=20)
    p.add_argument("--latency", type=float, default=0.05, help="SlowDB seconds per call (brief says 0.3)")
    p.add_argument("--flush", type=float, default=1.0, help="write-behind flush interval")
    p.add_argument("--seed", type=int, default=7)
    a = p.parse_args()
    ops = make_workload(a.ops, a.keys, a.seed)
    print(f"{a.ops} ops ({sum(o[0]=='w' for o in ops)} writes), {a.keys} keys, DB latency {a.latency*1000:.0f} ms\n")
    print(f"{'strategy':<14}{'total s':>9}{'avg read ms':>13}{'avg write ms':>14}{'db reads':>10}{'db writes':>11}{'DB lag s':>10}{'lost@crash':>12}")
    for cls in (CacheAside, WriteThrough, WriteBehind):
        r = run(cls, ops, a.latency, a.flush)
        print(f"{r['name']:<14}{r['total']:>9.2f}{r['avg_read']:>13.1f}{r['avg_write']:>14.1f}{r['db_reads']:>10}{r['db_writes']:>11}{r['stale']:>10.2f}{r['lost']:>12}")


if __name__ == "__main__":
    main()
