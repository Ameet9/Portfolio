"""Baseline vs hedged latency percentiles (scaled-down simulation). Run: python demo.py"""
import asyncio
import random
import time

from hedge import HedgeStats, hedged_call, make_backend, percentile


async def main() -> None:
    rng = random.Random(7)
    replicas = [make_backend(f"r{i}", rng, fast=0.010, slow=0.250, slow_prob=0.05) for i in range(3)]
    n, sem = 400, asyncio.Semaphore(25)

    async def timed(fn):
        async with sem:
            t = time.perf_counter()
            await fn()
            return time.perf_counter() - t

    base = await asyncio.gather(*[timed(replicas[0]) for _ in range(n)])
    print(f"baseline  p50={percentile(base,50)*1000:6.1f} ms  p95={percentile(base,95)*1000:6.1f} ms  p99={percentile(base,99)*1000:6.1f} ms")
    p75 = percentile(base, 75)
    for label, delay in (("hedge@p75", p75), ("hedge@p95", percentile(base, 95))):
        st = HedgeStats()
        lat = await asyncio.gather(*[timed(lambda: hedged_call(replicas, delay, st, max_attempts=2)) for _ in range(n)])
        print(f"{label:<9} p50={percentile(lat,50)*1000:6.1f} ms  p95={percentile(lat,95)*1000:6.1f} ms  p99={percentile(lat,99)*1000:6.1f} ms"
              f"   hedge rate {st.hedge_rate:5.1%}  extra calls {st.extra_calls}")


asyncio.run(main())
