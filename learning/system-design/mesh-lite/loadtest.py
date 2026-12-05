"""Fire 100 requests through the sidecar (in-process) and report split, retries and failures.

    python loadtest.py
"""
from __future__ import annotations

import asyncio
import collections
import random

import httpx

from backends import create_service_a, create_service_b
from sidecar import Upstream, create_sidecar

TOKEN = "demo-only-token"  # demo value; real deployments inject MESH_TOKEN from a secret store


async def run(n: int = 100, v1_weight: int = 80, v2_weight: int = 20, fail_rate: float = 0.2) -> dict:
    ups = [
        Upstream("v1", httpx.AsyncClient(transport=httpx.ASGITransport(app=create_service_b("v1", fail_rate, 1)), base_url="http://b1"), v1_weight),
        Upstream("v2", httpx.AsyncClient(transport=httpx.ASGITransport(app=create_service_b("v2", fail_rate, 2)), base_url="http://b2"), v2_weight),
    ]

    async def no_sleep(_s: float) -> None:  # keep the demo fast; backoff is unit-tested separately
        return None

    sidecar = create_sidecar(ups, TOKEN, rng=random.Random(42), sleep=no_sleep)
    sidecar_client = httpx.AsyncClient(transport=httpx.ASGITransport(app=sidecar), base_url="http://sidecar")
    service_a = create_service_a(sidecar_client, TOKEN)
    versions: collections.Counter[str] = collections.Counter()
    failures = 0
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=service_a), base_url="http://a") as a:
        for _ in range(n):
            r = await a.get("/call-b")
            if r.status_code == 200:
                versions[r.json()["b"]["version"]] += 1
            else:
                failures += 1
    stats = sidecar.state.stats
    return {"versions": versions, "failures": failures, "retried": stats["retried_requests"], "stats": stats}


async def main() -> None:
    res = await run()
    n = sum(res["versions"].values())
    print("config: 80% v1 / 20% v2, each backend fails 20% of calls, up to 3 attempts")
    for v in ("v1", "v2"):
        print(f"  {v}: {res['versions'][v]:>3} of {n} successful  ({100 * res['versions'][v] / n:.0f}%)")
    print(f"  requests that needed a retry: {res['retried']}")
    print(f"  requests that failed after all attempts: {res['failures']}")


if __name__ == "__main__":
    asyncio.run(main())
