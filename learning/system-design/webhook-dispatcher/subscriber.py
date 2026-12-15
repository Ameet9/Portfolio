"""Demo receiver: verifies signatures, dedupes by event id, and can misbehave on purpose."""
from __future__ import annotations

import random

from fastapi import FastAPI, Request, Response

from signing import verify
import asyncio


def create_subscriber(secret: bytes, *, fail_rate: float = 0.0, hang_rate: float = 0.0,
                      lose_response_rate: float = 0.0, hang_s: float = 5.0, seed: int | None = None) -> FastAPI:
    app = FastAPI()
    rng = random.Random(seed)
    app.state.processed = {}      # event_id -> payload (the idempotency record)
    app.state.process_count = 0   # real side effects performed
    app.state.duplicates = 0

    @app.post("/hook")
    async def hook(request: Request) -> Response:
        body = await request.body()
        if not verify(secret, body, request.headers.get("X-Timestamp", ""), request.headers.get("X-Signature", "")):
            return Response("bad signature", status_code=401)
        r = rng.random()
        if r < hang_rate:
            await asyncio.sleep(hang_s)
        elif r < hang_rate + fail_rate:
            return Response("boom", status_code=500)
        event_id = request.headers.get("X-Event-Id", "")
        if not event_id:
            return Response("missing event id", status_code=400)
        if event_id in app.state.processed:
            app.state.duplicates += 1
        else:
            app.state.processed[event_id] = body      # do the side effect exactly once
            app.state.process_count += 1
        if rng.random() < lose_response_rate:         # processed, but sender never learns it
            return Response("lost", status_code=500)
        return Response("ok", status_code=200)

    return app
