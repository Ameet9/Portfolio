"""Fire N concurrent requests at a small pool and report how it degrades."""
from __future__ import annotations

import argparse
import statistics
import time
from concurrent.futures import ThreadPoolExecutor

from pool import ConnectionPool, LoadShedError, PoolExhaustedError, Result, run_query


def one_request(pool: ConnectionPool, query_time: float) -> Result:
    start = time.perf_counter()
    try:
        conn = pool.acquire()
    except LoadShedError:
        now = time.perf_counter() - start
        return Result("shed", now, now)
    except PoolExhaustedError:
        now = time.perf_counter() - start
        return Result("timeout", now, now)
    waited = time.perf_counter() - start
    try:
        run_query(query_time)
    finally:
        pool.release(conn)
    return Result("ok", waited, time.perf_counter() - start)


def run(
    requests: int = 50,
    pool_size: int = 5,
    timeout: float = 2.0,
    query_time: float = 0.5,
    max_waiters: int | None = None,
) -> dict[str, float]:
    pool = ConnectionPool(pool_size, timeout, max_waiters)
    wall = time.perf_counter()
    with ThreadPoolExecutor(max_workers=requests) as ex:
        results = list(ex.map(lambda _: one_request(pool, query_time), range(requests)))
    wall = time.perf_counter() - wall

    ok = [r for r in results if r.outcome == "ok"]
    queued_ok = [r for r in ok if r.wait > 0.05]
    timeouts = sum(r.outcome == "timeout" for r in results)
    shed = sum(r.outcome == "shed" for r in results)
    waits = [r.wait for r in results]
    return {
        "requests": requests,
        "succeeded_immediately": len(ok) - len(queued_ok),
        "succeeded_after_queueing": len(queued_ok),
        "timed_out": timeouts,
        "shed": shed,
        "avg_wait_s": statistics.mean(waits),
        "max_wait_s": max(waits),
        "failure_pct": 100 * (timeouts + shed) / requests,
        "wall_s": wall,
    }


def report(title: str, m: dict[str, float]) -> None:
    print(f"\n== {title} ==")
    print(f"requests:                  {m['requests']}")
    print(f"succeeded immediately:     {m['succeeded_immediately']}")
    print(f"succeeded after queueing:  {m['succeeded_after_queueing']}")
    print(f"timed out (backpressure):  {m['timed_out']}")
    print(f"shed (load shedding):      {m['shed']}")
    print(f"avg wait: {m['avg_wait_s']:.2f}s | max wait: {m['max_wait_s']:.2f}s | "
          f"failures: {m['failure_pct']:.0f}% | wall: {m['wall_s']:.2f}s")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--requests", type=int, default=50)
    p.add_argument("--pool-size", type=int, default=5)
    p.add_argument("--timeout", type=float, default=2.0)
    p.add_argument("--query-time", type=float, default=0.5)
    p.add_argument("--max-waiters", type=int, default=10)
    a = p.parse_args()

    report("Backpressure: wait up to timeout, then fail",
           run(a.requests, a.pool_size, a.timeout, a.query_time))
    report(f"Load shedding: reject when >{a.max_waiters} already waiting",
           run(a.requests, a.pool_size, a.timeout, a.query_time, a.max_waiters))


if __name__ == "__main__":
    main()
