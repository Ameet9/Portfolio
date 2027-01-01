"""FastAPI demo: the same slow backend served naively and through SingleFlight."""
from __future__ import annotations

import asyncio
import re
import time

from fastapi import FastAPI, HTTPException

from singleflight import SingleFlight

KEY_RE = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")


def create_app(delay: float = 2.0, ttl: float = 0.0, waiter_timeout: float | None = None) -> FastAPI:
    app = FastAPI()
    flight = SingleFlight(ttl=ttl)
    counters = {"naive": 0, "coalesced": 0}
    app.state.flight, app.state.counters = flight, counters

    def check(key: str) -> None:
        if not KEY_RE.match(key):
            raise HTTPException(422, "invalid key")

    async def slow(key: str, counter: str) -> dict:
        counters[counter] += 1
        await asyncio.sleep(delay)
        if key == "boom":
            raise RuntimeError("backend exploded")
        return {"key": key, "computed_at": time.time()}

    @app.get("/naive/{key}")
    async def naive(key: str):
        check(key)
        try:
            return await slow(key, "naive")
        except RuntimeError as e:
            raise HTTPException(502, str(e))

    @app.get("/slow-data/{key}")
    async def coalesced(key: str):
        check(key)
        try:
            return await flight.do(key, lambda: slow(key, "coalesced"), timeout=waiter_timeout)
        except asyncio.TimeoutError:
            raise HTTPException(504, "timed out waiting for the shared call")
        except RuntimeError as e:
            raise HTTPException(502, str(e))

    @app.get("/stats")
    async def stats():
        return {**counters, "in_flight": flight.in_flight, **flight.stats.__dict__}

    return app
