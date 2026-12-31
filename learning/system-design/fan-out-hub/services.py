"""Three mock downstream services (users 100 ms, orders 300 ms, recommendations 100 ms but sometimes 3 s) + the BFF app."""
from __future__ import annotations

import asyncio
import re
from typing import Any, Callable, Optional

import httpx
from fastapi import FastAPI, HTTPException

from fanout import Dependency, aggregate

UID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def create_service(name: str, delay: Callable[[str], float] | float, fail: Callable[[str], bool] = lambda uid: False) -> FastAPI:
    app = FastAPI(title=name)
    app.state.calls = 0

    @app.get("/{user_id}")
    async def get(user_id: str) -> dict[str, Any]:
        if not UID.match(user_id):
            raise HTTPException(400, "bad user id")
        app.state.calls += 1
        await asyncio.sleep(delay(user_id) if callable(delay) else delay)
        if fail(user_id):
            raise HTTPException(503, f"{name} unavailable")
        return {"service": name, "user_id": user_id}
    return app


def http_dependency(name: str, client: httpx.AsyncClient, timeout: float = 1.0, **kw: Any) -> Dependency:
    async def call(user_id: str) -> Any:
        r = await client.get(f"/{user_id}")
        r.raise_for_status()
        return r.json()
    return Dependency(name, call, timeout=timeout, **kw)


def create_bff(deps: dict[str, Dependency], concurrent: bool = True) -> FastAPI:
    app = FastAPI(title="bff")
    app.state.concurrent = concurrent

    @app.get("/dashboard/{user_id}")
    async def dashboard(user_id: str) -> dict[str, Any]:
        if not UID.match(user_id):                     # validate at the boundary before it is forwarded downstream
            raise HTTPException(400, "bad user id")
        return await aggregate(deps, user_id, concurrent=app.state.concurrent)
    return app
