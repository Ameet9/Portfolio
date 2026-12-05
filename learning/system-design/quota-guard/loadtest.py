"""Before/after: tenant A sends 10x the requests of B and C against a shared 2-worker pool.

    python loadtest.py
"""
from __future__ import annotations

import asyncio
import random
import statistics
import time

import httpx

from app import create_app
from scheduler import Scheduler

LOAD = {"a": 100, "b": 10, "c": 10}


async def scenario(policy: str, **kw) -> dict[str, dict[str, float]]:
    sched = Scheduler(policy=policy, workers=2, service_s=0.05, **kw)
    app = create_app(sched)
    order = [t for t, n in LOAD.items() for _ in range(n)]
    random.Random(11).shuffle(order)  # arrivals interleaved, as in real traffic
    lat: dict[str, list[float]] = {t: [] for t in LOAD}
    rejected = dict.fromkeys(LOAD, 0)

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t", timeout=60) as c:
        async def one(tenant: str) -> None:
            start = time.perf_counter()
            r = await c.get("/work", headers={"X-Tenant-ID": tenant})
            if r.status_code == 200:
                lat[tenant].append((time.perf_counter() - start) * 1000)
            else:
                rejected[tenant] += 1

        began = time.perf_counter()
        await asyncio.gather(*(one(t) for t in order))
        elapsed = time.perf_counter() - began
    await sched.close()

    def p95(xs: list[float]) -> float:
        return statistics.quantiles(xs, n=20)[-1] if len(xs) > 1 else (xs[0] if xs else float("nan"))

    return {t: {"mean": statistics.mean(v) if v else float("nan"), "p95": p95(v), "done": len(v),
                "rejected": rejected[t], "elapsed": elapsed} for t, v in lat.items()}


def show(title: str, res: dict[str, dict[str, float]]) -> None:
    print(f"\n{title}  (total {res['a']['elapsed']:.2f}s)")
    print(f"{'tenant':<8}{'done':>6}{'429s':>6}{'mean ms':>10}{'p95 ms':>9}")
    for t, r in res.items():
        print(f"{t:<8}{r['done']:>6}{r['rejected']:>6}{r['mean']:>10.0f}{r['p95']:>9.0f}")


async def main() -> None:
    show("BEFORE  FIFO + generous per-tenant token bucket", await scenario("fifo", bucket_rate=1000))
    show("AFTER   weighted fair queue, equal weights", await scenario("wfq"))
    show("AFTER   weighted fair queue, a=1 b=3 c=3 (b, c are 'paid')", await scenario("wfq", weights={"a": 1, "b": 3, "c": 3}))


if __name__ == "__main__":
    asyncio.run(main())
