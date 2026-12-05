"""Fire N concurrent requests at an endpoint and report errors, p95 latency, throughput.

    python loadtest.py                      # in-process against the fake DB
    python loadtest.py --url http://localhost:8000   # against a running server
"""
from __future__ import annotations

import argparse
import asyncio
import statistics
import time
from dataclasses import dataclass

import httpx


@dataclass
class Result:
    endpoint: str
    total: int
    errors: int
    p95_ms: float
    rps: float


async def hammer(client: httpx.AsyncClient, endpoint: str, concurrency: int, rounds: int) -> Result:
    latencies: list[float] = []
    errors = 0

    async def one() -> None:
        nonlocal errors
        start = time.perf_counter()
        resp = await client.get(endpoint)
        latencies.append((time.perf_counter() - start) * 1000)
        errors += resp.status_code != 200

    began = time.perf_counter()
    for _ in range(rounds):
        await asyncio.gather(*(one() for _ in range(concurrency)))
    elapsed = time.perf_counter() - began
    p95 = statistics.quantiles(latencies, n=20)[-1] if len(latencies) >= 2 else latencies[0]
    total = concurrency * rounds
    return Result(endpoint, total, errors, p95, total / elapsed)


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url")
    ap.add_argument("--concurrency", type=int, default=50)
    ap.add_argument("--rounds", type=int, default=3)
    args = ap.parse_args()

    if args.url:
        client = httpx.AsyncClient(base_url=args.url, timeout=30)
    else:
        from app import app

        client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", timeout=30)

    async with client:
        print(f"{'endpoint':<10}{'requests':>9}{'errors':>8}{'err %':>7}{'p95 ms':>9}{'req/s':>8}")
        for endpoint in ("/naive", "/pooled"):
            r = await hammer(client, endpoint, args.concurrency, args.rounds)
            print(f"{r.endpoint:<10}{r.total:>9}{r.errors:>8}{100 * r.errors / r.total:>6.0f}%{r.p95_ms:>9.0f}{r.rps:>8.1f}")


if __name__ == "__main__":
    asyncio.run(main())
