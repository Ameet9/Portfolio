"""Trivial backends. Service B has versions (v1/v2) and an optional failure rate for retry demos.

    VERSION=v1 FAIL_RATE=0.2 uvicorn backends:b_app --port 9001
"""
from __future__ import annotations

import os
import random

import httpx
from fastapi import FastAPI, HTTPException, Request


def create_service_b(version: str, fail_rate: float = 0.0, seed: int | None = None) -> FastAPI:
    rng = random.Random(seed)
    app = FastAPI(title=f"service-b-{version}")

    @app.api_route("/hello", methods=["GET", "POST"])
    async def hello(request: Request) -> dict[str, str]:
        if rng.random() < fail_rate:
            raise HTTPException(status_code=503, detail="transient backend failure")
        return {"service": "b", "version": version, "method": request.method}

    return app


def create_service_a(sidecar: httpx.AsyncClient, token: str) -> FastAPI:
    """Service A knows only 'talk to my local sidecar'. No retries, routing or auth logic here."""
    app = FastAPI(title="service-a")

    @app.get("/call-b")
    async def call_b() -> dict[str, object]:
        resp = await sidecar.get("/hello", headers={"X-Mesh-Token": token})
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail="upstream failed")
        return {"from": "a", "b": resp.json()}

    return app


b_app = create_service_b(os.getenv("VERSION", "v1"), float(os.getenv("FAIL_RATE", "0")))
