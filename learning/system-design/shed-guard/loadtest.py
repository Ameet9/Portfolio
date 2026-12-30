"""Burst test: bounded+shedding gate vs an effectively unbounded queue.   python loadtest.py

Service times are scaled down (50-200 ms instead of 0.5-2 s) so the run takes seconds; the ratios
are what matter. 300 requests (10% high, 30% normal, 60% low) arrive at once; 4 workers.
"""
import asyncio
import random
import time

import httpx

from app import create_app, slow_downstream
from gate import ShedGate, percentile

N, WORKERS = 300, 4


async def run(label: str, limit: int, max_wait: float, spread: float = 0.0) -> None:
    gate = ShedGate(limit=limit, workers=WORKERS, max_wait=max_wait)
    app = create_app(gate, slow_downstream(0.05, 0.2))
    rnd = random.Random(5)
    mix = ["high"] * 30 + ["normal"] * 90 + ["low"] * 180
    rnd.shuffle(mix)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t", timeout=60) as c:
            async def one(p, delay=0.0):
                await asyncio.sleep(delay)
                t = time.perf_counter()
                r = await c.post("/process", headers={"X-Priority": p})
                return p, r.status_code, time.perf_counter() - t, r.headers.get("Retry-After")
            t0 = time.perf_counter()
            res = await asyncio.gather(*(one(p, i * spread / len(mix)) for i, p in enumerate(mix)))
            wall = time.perf_counter() - t0
            m = (await c.get("/metrics")).json()
    print(f"\n== {label}  (limit={limit}, arrivals spread over {spread:.0f}s) ==  wall {wall:.1f}s")
    for p in ("high", "normal", "low"):
        ok = [r for r in res if r[0] == p and r[1] == 200]
        shed = [r for r in res if r[0] == p and r[1] == 503]
        lat = [r[2] for r in ok]
        print(f"  {p:>6}: served {len(ok):>3}  shed {len(shed):>3}   served p50 {percentile(lat,.5)*1e3:6.0f} ms  p95 {percentile(lat,.95)*1e3:6.0f} ms")
    sheds = [r for r in res if r[1] == 503]
    fast = [r[2] for r in sheds]
    if sheds:
        print(f"  shed answers: p95 {percentile(fast,.95)*1e3:.0f} ms, Retry-After values {sorted({r[3] for r in sheds})[:5]}")
    print(f"  server view: expired in queue {sum(m['expired'].values())}, p95 queue wait {m['p95_queue_wait_s']*1e3:.0f} ms")


async def main() -> None:
    print("A) instantaneous burst: everything arrives in the same millisecond")
    await run("ShedGuard", limit=20, max_wait=10)
    await run("unbounded queue", limit=10_000, max_wait=10_000)
    print("\nB) sustained overload: ~2x capacity (capacity is about 32 req/s) for 5 s")
    await run("ShedGuard", limit=20, max_wait=10, spread=5.0)
    await run("unbounded queue", limit=10_000, max_wait=10_000, spread=5.0)


if __name__ == "__main__":
    asyncio.run(main())
