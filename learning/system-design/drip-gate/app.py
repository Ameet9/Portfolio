"""HTTP front for the leaky bucket. POST /request enqueues (202) or answers 429 + Retry-After. Bearer token required."""
import hmac
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse

from dripgate import LeakyBucket


def create_app(bucket: LeakyBucket, token: str) -> FastAPI:
    if len(token) < 16:
        raise ValueError("token must be at least 16 characters")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        bucket.start()
        yield
        await bucket.stop()

    app = FastAPI(title="DripGate", lifespan=lifespan, docs_url=None, redoc_url=None)
    app.state.bucket = bucket

    def auth(authorization: str | None = Header(default=None)) -> None:
        if not authorization or not authorization.startswith("Bearer ") or not hmac.compare_digest(authorization[7:].encode(), token.encode()):
            raise HTTPException(401, "unauthorized")

    @app.post("/request", status_code=202, dependencies=[Depends(auth)])
    async def request(payload: dict | None = None):
        if not bucket.offer(payload or {}):
            return JSONResponse({"error": "bucket full"}, status_code=429, headers={"Retry-After": str(max(1, round(bucket.retry_after() + 0.5)))})
        return {"queued": True, "depth": bucket.depth}

    @app.get("/metrics", dependencies=[Depends(auth)])
    async def metrics():
        return {**bucket.metrics.summary(), "depth": bucket.depth, "capacity": bucket.capacity}

    return app


def app_from_env() -> FastAPI:
    return create_app(LeakyBucket(int(os.environ.get("CAPACITY", "50")), float(os.environ.get("LEAK_RATE", "10"))), os.environ["DRIPGATE_TOKEN"])
