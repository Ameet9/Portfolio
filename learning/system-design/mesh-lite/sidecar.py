"""MeshLite sidecar: token handshake, retry with backoff, weighted traffic splitting.

    MESH_TOKEN=... UPSTREAMS="v1=http://localhost:9001@80,v2=http://localhost:9002@20" \
        uvicorn sidecar:app --port 8000

The backend knows nothing about any of this. That is the sidecar pattern.
"""
from __future__ import annotations

import asyncio
import hmac
import os
import random
from dataclasses import dataclass
from typing import Awaitable, Callable

import httpx
from fastapi import FastAPI, Request, Response

IDEMPOTENT = {"GET", "HEAD", "OPTIONS", "PUT", "DELETE"}
# Never forward hop-by-hop headers, or the mesh credential, to the application.
STRIP_REQUEST = {"host", "content-length", "connection", "transfer-encoding", "x-mesh-token"}
STRIP_RESPONSE = {"content-length", "transfer-encoding", "connection", "content-encoding"}


@dataclass
class Upstream:
    name: str
    client: httpx.AsyncClient
    weight: float


def parse_upstreams(raw: str, timeout: float = 2.0) -> list[Upstream]:
    """'v1=http://host:9001@80,v2=http://host:9002@20'"""
    out = []
    for part in filter(None, (p.strip() for p in raw.split(","))):
        name, _, rest = part.partition("=")
        url, _, weight = rest.rpartition("@")
        if not (name and url and float(weight) > 0):
            raise ValueError(f"bad upstream entry {part!r}")
        out.append(Upstream(name, httpx.AsyncClient(base_url=url, timeout=timeout), float(weight)))
    if not out:
        raise ValueError("no upstreams configured")
    return out


def create_sidecar(
    upstreams: list[Upstream],
    token: str,
    max_attempts: int = 3,
    backoff_base_s: float = 0.05,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    rng: random.Random | None = None,
) -> FastAPI:
    if not token:
        raise ValueError("a non-empty mesh token is required")
    if not upstreams or any(u.weight <= 0 for u in upstreams):
        raise ValueError("need upstreams with positive weights")
    rng = rng or random.Random()
    app = FastAPI(title="meshlite-sidecar")
    app.state.stats = {"served": {u.name: 0 for u in upstreams}, "retried_requests": 0, "failed": 0, "rejected": 0}
    stats = app.state.stats

    def pick() -> Upstream:
        return rng.choices(upstreams, weights=[u.weight for u in upstreams])[0]

    @app.get("/_mesh/stats")
    async def get_stats(request: Request) -> dict[str, object]:
        if not hmac.compare_digest(request.headers.get("x-mesh-token", ""), token):
            return Response(status_code=403)  # type: ignore[return-value]
        return stats

    @app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
    async def proxy(path: str, request: Request) -> Response:
        # Handshake first, in constant time. Stand-in for mTLS: only trusted peers get through.
        if not hmac.compare_digest(request.headers.get("x-mesh-token", ""), token):
            stats["rejected"] += 1
            return Response("mesh handshake failed", status_code=403)

        body = await request.body()
        headers = {k: v for k, v in request.headers.items() if k.lower() not in STRIP_REQUEST}
        # Retrying a non-idempotent call can duplicate side effects (two orders); only retry
        # those when the caller supplied an idempotency key.
        retryable = request.method in IDEMPOTENT or "idempotency-key" in request.headers
        attempts_allowed = max_attempts if retryable else 1

        last: Response | None = None
        for attempt in range(1, attempts_allowed + 1):
            upstream = pick()  # each attempt re-balances, like a real mesh
            try:
                resp = await upstream.client.request(
                    request.method, "/" + path, params=request.query_params, content=body, headers=headers
                )
            except httpx.TransportError:
                last = Response("upstream unreachable", status_code=502)
            else:
                out_headers = {k: v for k, v in resp.headers.items() if k.lower() not in STRIP_RESPONSE}
                last = Response(resp.content, status_code=resp.status_code, headers=out_headers)
                if resp.status_code < 500:
                    stats["served"][upstream.name] += 1
                    if attempt > 1:
                        stats["retried_requests"] += 1
                    last.headers["x-mesh-upstream"] = upstream.name
                    last.headers["x-mesh-attempts"] = str(attempt)
                    return last
            if attempt < attempts_allowed:
                await sleep(backoff_base_s * 2 ** (attempt - 1))  # 50ms, 100ms, ...

        stats["failed"] += 1
        if attempts_allowed > 1:
            stats["retried_requests"] += 1
        assert last is not None
        last.headers["x-mesh-attempts"] = str(attempts_allowed)
        return last

    return app


app = create_sidecar(
    parse_upstreams(os.getenv("UPSTREAMS", "v1=http://localhost:9001@80,v2=http://localhost:9002@20")),
    token=os.environ.get("MESH_TOKEN", ""),
) if os.getenv("MESH_TOKEN") else FastAPI()
