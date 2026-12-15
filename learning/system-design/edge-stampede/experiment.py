"""Cause a cache stampede, then fix it. Needs nginx (NGINX_BIN or PATH).

For each mode: warm one key, wait for the TTL to expire, fire N concurrent requests for it,
and read how many actually reached the origin (asked directly, bypassing the cache).
"""
from __future__ import annotations

import asyncio
import statistics
import tempfile
import time
from collections import Counter
from pathlib import Path

import httpx

from edge import Nginx, Origin

N, TTL, ORIGIN_DELAY = 50, 3, 2.0


async def one(client: httpx.AsyncClient, url: str):
    t = time.perf_counter()
    try:
        r = await client.get(url, timeout=15)
        return r.status_code, r.headers.get("x-cache-status", "-"), time.perf_counter() - t
    except httpx.HTTPError:
        return 0, "error", time.perf_counter() - t


async def stampede(lock: bool, stale: bool) -> dict:
    origin = Origin(ORIGIN_DELAY).start()
    with tempfile.TemporaryDirectory() as td:
        edge = Nginx(Path(td), origin.port, TTL, lock, stale).start()
        try:
            async with httpx.AsyncClient(limits=httpx.Limits(max_connections=200)) as c, \
                    httpx.AsyncClient() as direct:
                url = f"{edge.url}/product/7"
                first = await one(c, url)                       # MISS, fills the cache
                second = await one(c, url)                      # HIT
                await asyncio.sleep(TTL + 0.5)                  # entry is now expired
                await direct.post(f"http://127.0.0.1:{origin.port}/_reset")
                results = await asyncio.gather(*[one(c, url) for _ in range(N)])
                hits = (await direct.get(f"http://127.0.0.1:{origin.port}/_stats")).json()["product"]
        finally:
            edge.stop(); origin.stop()
    lat = sorted(r[2] for r in results)
    return {"warm": (first[1], second[1]), "origin_hits": hits, "status": dict(Counter(r[1] for r in results)),
            "codes": dict(Counter(r[0] for r in results)), "p50": statistics.median(lat), "max": lat[-1]}


async def origin_down(stale: bool) -> tuple[int, str]:
    origin = Origin(0.2).start()
    with tempfile.TemporaryDirectory() as td:
        edge = Nginx(Path(td), origin.port, TTL, True, stale).start()
        try:
            async with httpx.AsyncClient() as c:
                await one(c, f"{edge.url}/product/9")           # warm
                origin.stop()                                   # origin dies
                await asyncio.sleep(TTL + 0.5)                  # cached entry expires
                code, status, _ = await one(c, f"{edge.url}/product/9")
        finally:
            edge.stop(); origin.stop()
    return code, status


async def main() -> None:
    print(f"{N} concurrent requests for one just-expired key; origin takes {ORIGIN_DELAY}s; TTL {TTL}s\n")
    print(f"{'mode':<34}{'origin hits':>12}{'p50 s':>8}{'max s':>8}  statuses")
    for label, lock, stale in (("no protection", False, False),
                               ("proxy_cache_lock", True, False),
                               ("lock + use_stale updating", True, True)):
        r = await stampede(lock, stale)
        print(f"{label:<34}{r['origin_hits']:>12}{r['p50']:>8.2f}{r['max']:>8.2f}  {r['status']}")
    print("\norigin killed after warm-up, entry expired, one request:")
    for stale in (False, True):
        code, status = await origin_down(stale)
        print(f"  use_stale {'on ' if stale else 'off'} -> HTTP {code}, X-Cache-Status {status}")


if __name__ == "__main__":
    asyncio.run(main())
