"""FastAPI wrappers: an origin app and an edge app. Run `python run_demo.py` for real processes on real ports."""
from __future__ import annotations

import asyncio
import os
import re
from typing import Any, Callable, Optional

import httpx
from fastapi import FastAPI, Header, HTTPException

from edgecache import EdgeNode

ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")           # validate at the boundary: ids become cache keys and URL parts


def _valid(content_id: str) -> str:
    if not ID_RE.match(content_id):
        raise HTTPException(400, "invalid content id")
    return content_id


def create_origin(delay: float = 0.3) -> FastAPI:
    app = FastAPI(title="origin")
    app.state.version: dict[str, int] = {}
    app.state.requests = 0

    @app.get("/content/{content_id}")
    async def get_content(content_id: str) -> dict[str, Any]:
        _valid(content_id)
        app.state.requests += 1
        await asyncio.sleep(delay)
        v = app.state.version.get(content_id, 1)
        return {"id": content_id, "version": v, "body": f"content {content_id} v{v}"}

    @app.put("/content/{content_id}")
    async def update(content_id: str) -> dict[str, Any]:
        _valid(content_id)
        app.state.version[content_id] = app.state.version.get(content_id, 1) + 1
        return {"id": content_id, "version": app.state.version[content_id]}

    @app.get("/stats")
    async def stats() -> dict[str, int]:
        return {"requests": app.state.requests}
    return app


def create_edge(name: str, origin_client: httpx.AsyncClient, ttl: float = 30.0, swr: float = 0.0,
                clock: Optional[Callable[[], float]] = None, admin_token: Optional[str] = None) -> FastAPI:
    """`origin_client` is injected so tests can point it at the origin app in-process.
    PURGE requires `X-Admin-Token` when admin_token is set (purge is a privileged operation; /content stays public)."""
    app = FastAPI(title=f"edge-{name}")

    async def fetch(key: str) -> Any:
        r = await origin_client.get(f"/content/{key}")
        r.raise_for_status()
        return r.json()

    kw = {"clock": clock} if clock else {}
    node = EdgeNode(name, fetch, ttl=ttl, swr=swr, **kw)
    app.state.node = node

    @app.get("/content/{content_id}")
    async def get_content(content_id: str) -> dict[str, Any]:
        _valid(content_id)
        try:
            data, status = await node.get(content_id)
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"origin unavailable: {type(exc).__name__}")
        return {"edge": name, "cache": status, "data": data}

    @app.delete("/content/{content_id}")
    async def purge(content_id: str, x_admin_token: Optional[str] = Header(default=None)) -> dict[str, Any]:
        _valid(content_id)
        if admin_token is not None and x_admin_token != admin_token:
            raise HTTPException(403, "purge requires a valid admin token")
        return {"edge": name, "purged": node.purge(content_id)}

    @app.get("/stats")
    async def stats() -> dict[str, Any]:
        s = node.stats
        return {"edge": name, "requests": s.requests, "hits": s.hits, "stale_hits": s.stale_hits, "misses": s.misses,
                "coalesced": s.coalesced, "origin_fetches": s.origin_fetches, "hit_ratio": round(s.hit_ratio, 4),
                "avg_latency_ms": round(s.avg_latency * 1000, 2)}
    return app
