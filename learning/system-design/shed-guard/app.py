"""FastAPI front for ShedGate.   uvicorn --factory app:create_app --port 8400

POST /process        header X-Priority: high | normal | low (default normal)
                     200 result | 503 + Retry-After when shed or expired | 400 bad priority
GET  /metrics        counters and queue stats. If SHEDGUARD_METRICS_TOKEN is set, it must be sent as
                     "Authorization: Bearer <token>" (constant-time compare). Unset = open demo.
"""
from __future__ import annotations

import asyncio
import hmac
import os
import random
from contextlib import asynccontextmanager
from typing import Awaitable, Callable

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from gate import PRIORITIES, AdaptiveLimit, Shed, ShedGate

Downstream = Callable[[], Awaitable[object]]


def slow_downstream(lo: float = 0.5, hi: float = 2.0) -> Downstream:
    async def work() -> object:
        d = random.uniform(lo, hi)
        await asyncio.sleep(d)
        return {"processed": True, "took_s": round(d, 3)}
    return work


def create_app(gate: ShedGate | None = None, downstream: Downstream | None = None) -> FastAPI:
    work = downstream or slow_downstream(
        float(os.environ.get("SHEDGUARD_MIN_S", "0.5")), float(os.environ.get("SHEDGUARD_MAX_S", "2.0")))

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        g = gate or ShedGate(
            limit=int(os.environ.get("SHEDGUARD_LIMIT", "20")), workers=int(os.environ.get("SHEDGUARD_WORKERS", "4")),
            adaptive=AdaptiveLimit(int(os.environ.get("SHEDGUARD_LIMIT", "20"))) if os.environ.get("SHEDGUARD_ADAPTIVE") == "1" else None)
        app.state.gate = g
        g.start()
        yield
        await g.stop()

    app = FastAPI(title="ShedGuard", lifespan=lifespan)

    @app.post("/process")
    async def process(request: Request, x_priority: str = Header(default="normal")):
        priority = x_priority.strip().lower()
        if priority not in PRIORITIES:
            raise HTTPException(400, f"X-Priority must be one of {list(PRIORITIES)}")
        try:
            return await request.app.state.gate.submit(priority, work)
        except Shed as s:
            return JSONResponse({"detail": s.reason, "retry_after_s": s.retry_after}, status_code=503,
                                headers={"Retry-After": str(s.retry_after)})

    @app.get("/metrics")
    async def metrics(request: Request, authorization: str | None = Header(default=None)):
        token = os.environ.get("SHEDGUARD_METRICS_TOKEN")
        if token and not hmac.compare_digest((authorization or "").encode(), f"Bearer {token}".encode()):
            raise HTTPException(401, "metrics token required")
        return request.app.state.gate.snapshot()

    return app
