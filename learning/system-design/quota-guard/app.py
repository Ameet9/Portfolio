"""QuotaGuard API.  POLICY=wfq|fifo  WEIGHTS=paid:3,free:1  uvicorn app:app

Tenant identity comes from X-Tenant-ID. In a real gateway this must come from an authenticated
credential, not a client-supplied header, or any caller can pick a heavy tenant's weight.
Scaling out (not implemented): per-instance queues with consistent hashing of tenant -> instance
(fairness is then exact per instance), or shared Redis-backed queues / counters (fairness is global
but every request pays a network round-trip and Redis becomes a dependency to protect).
"""
from __future__ import annotations

import os
import re

from fastapi import FastAPI, Header, HTTPException

from fairqueue import QueueFull
from scheduler import RateLimited, Scheduler

TENANT_RE = re.compile(r"^[a-z0-9_-]{1,32}$")


def parse_weights(raw: str) -> dict[str, float]:
    out: dict[str, float] = {}
    for part in filter(None, (p.strip() for p in raw.split(","))):
        name, _, value = part.partition(":")
        if not TENANT_RE.match(name) or float(value) <= 0:
            raise ValueError(f"bad weight entry {part!r}")
        out[name] = float(value)
    return out


def create_app(scheduler: Scheduler | None = None) -> FastAPI:
    sched = scheduler or Scheduler(
        policy=os.getenv("POLICY", "wfq"),
        weights=parse_weights(os.getenv("WEIGHTS", "")),
    )
    app = FastAPI(title="QuotaGuard")
    app.state.scheduler = sched

    @app.get("/work")
    async def work(x_tenant_id: str = Header(...)) -> dict[str, str]:
        if not TENANT_RE.match(x_tenant_id):
            raise HTTPException(status_code=400, detail="invalid X-Tenant-ID")
        try:
            await sched.submit(x_tenant_id)
        except (RateLimited, QueueFull) as exc:
            raise HTTPException(status_code=429, detail=str(exc), headers={"Retry-After": "1"}) from exc
        return {"tenant": x_tenant_id, "status": "done"}

    return app


app = create_app()
