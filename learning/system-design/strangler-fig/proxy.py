"""The strangler facade: every request goes through here; config decides legacy vs new per resource.

Modes per resource (first path segment):
  legacy  -> always legacy            new    -> new service (falls back to legacy if it is down)
  canary  -> `percent` of routing keys to new, rest legacy (deterministic per key, so one user is never flipped)
  shadow  -> serve legacy; also replay GETs on new and record differences (parity check before cutover)
Anything not listed uses "default" (legacy).
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import os
import time
from typing import Callable

import httpx
from fastapi import FastAPI, Request, Response

MODES = {"legacy", "new", "canary", "shadow"}
HOP = {"host", "content-length", "connection", "keep-alive", "transfer-encoding", "upgrade", "te", "trailer"}
IDEMPOTENT = {"GET", "HEAD", "OPTIONS"}
BREAKER_THRESHOLD, BREAKER_COOLDOWN = 3, 10.0


def validate_config(cfg: object) -> dict:
    if not isinstance(cfg, dict):
        raise ValueError("config must be an object")
    out = {"default": "legacy"}
    if cfg.get("default", "legacy") != "legacy":
        raise ValueError('"default" must be "legacy" (nothing else is guaranteed to exist)')
    for name, rule in cfg.items():
        if name == "default":
            continue
        if not isinstance(name, str) or not name.isidentifier():
            raise ValueError(f"bad resource name {name!r}")
        if not isinstance(rule, dict) or rule.get("mode") not in MODES:
            raise ValueError(f"{name}: mode must be one of {sorted(MODES)}")
        pct = rule.get("percent", 0)
        if rule["mode"] == "canary" and (isinstance(pct, bool) or not isinstance(pct, int) or not 0 <= pct <= 100):
            raise ValueError(f"{name}: percent must be an integer 0-100")
        out[name] = {"mode": rule["mode"], "percent": pct}
    return out


class ConfigSource:
    """Reads the JSON file when its mtime changes. A bad edit keeps the last good config (and records the error):
    a typo in a routing file must not take the facade down."""
    def __init__(self, path: str) -> None:
        self.path, self._mtime, self.config, self.last_error = path, None, {"default": "legacy"}, None

    def get(self) -> dict:
        try:
            m = os.stat(self.path).st_mtime_ns
        except OSError as e:
            self.last_error = f"{type(e).__name__}: {e}"
            return self.config
        if m != self._mtime:                                     # parse once per file change, not per request
            self._mtime = m
            try:
                with open(self.path, encoding="utf-8") as f:
                    self.config = validate_config(json.load(f))
                self.last_error = None
            except Exception as e:                               # bad JSON or bad schema: keep the last good config
                self.last_error = f"{type(e).__name__}: {e}"
        return self.config


def pick_backend(rule: dict | None, resource: str, key: str) -> str:
    """Pure routing decision: 'legacy' | 'new' | 'shadow'."""
    if not rule:
        return "legacy"
    if rule["mode"] == "canary":
        bucket = int(hashlib.md5(f"{resource}:{key}".encode()).hexdigest(), 16) % 100
        return "new" if bucket < rule["percent"] else "legacy"
    return rule["mode"]


class Breaker:
    def __init__(self, clock: Callable[[], float]) -> None:
        self.fails, self.open_until, self.clock = 0, 0.0, clock

    def allow(self) -> bool:
        return self.clock() >= self.open_until

    def failure(self) -> None:
        self.fails += 1
        if self.fails >= BREAKER_THRESHOLD:
            self.open_until, self.fails = self.clock() + BREAKER_COOLDOWN, 0

    def success(self) -> None:
        self.fails = 0


def create_proxy(config: Callable[[], dict], legacy: httpx.AsyncClient, new: dict[str, httpx.AsyncClient],
                 clock: Callable[[], float] = time.monotonic) -> FastAPI:
    app = FastAPI(title="strangler proxy", docs_url=None, redoc_url=None, openapi_url=None)
    breakers = {r: Breaker(clock) for r in new}
    diffs: list[dict] = []
    pending: set[asyncio.Task] = set()
    app.state.diffs, app.state.breakers = diffs, breakers

    async def drain() -> None:
        if pending:
            await asyncio.gather(*list(pending), return_exceptions=True)
    app.state.drain = drain

    async def send(client: httpx.AsyncClient, req: Request, body: bytes) -> httpx.Response:
        headers = {k: v for k, v in req.headers.items() if k.lower() not in HOP}
        return await client.request(req.method, req.url.path + (f"?{req.url.query}" if req.url.query else ""),
                                    content=body, headers=headers)

    def reply(r: httpx.Response, served_by: str, reason: str) -> Response:
        out = Response(content=r.content, status_code=r.status_code, media_type=r.headers.get("content-type"))
        out.headers["X-Served-By"], out.headers["X-Route-Reason"] = served_by, reason
        return out

    async def shadow_compare(req: Request, body: bytes, resource: str, legacy_resp: httpx.Response) -> None:
        try:
            other = await send(new[resource], req, body)
            same = other.status_code == legacy_resp.status_code and other.content == legacy_resp.content
            if not same:
                diffs.append({"path": req.url.path, "legacy": [legacy_resp.status_code, legacy_resp.text[:200]],
                              "new": [other.status_code, other.text[:200]]})
        except Exception as e:
            diffs.append({"path": req.url.path, "new_error": type(e).__name__})

    @app.get("/_proxy/config")
    def show_config() -> dict:
        return {"config": config(), "breakers_open": [r for r, b in breakers.items() if not b.allow()]}

    @app.get("/_proxy/diffs")
    def show_diffs() -> list[dict]:
        return diffs

    @app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
    async def route(path: str, req: Request) -> Response:
        resource = path.split("/", 1)[0]
        body = await req.body()
        key = req.headers.get("x-routing-key") or (req.client.host if req.client else "anon")
        target = pick_backend(config().get(resource), resource, key) if resource in new else "legacy"
        reason = "config"
        if target in ("new", "shadow") and not breakers[resource].allow():
            target, reason = "legacy", "breaker-open"

        if target == "new":
            try:
                r = await send(new[resource], req, body)
                if r.status_code >= 500:
                    raise httpx.HTTPStatusError("5xx", request=r.request, response=r)
                breakers[resource].success()
                return reply(r, "new", reason)
            except Exception as e:
                breakers[resource].failure()
                # Falling back is safe if the request is idempotent, or if it never reached the new service.
                if req.method in IDEMPOTENT or isinstance(e, httpx.ConnectError):
                    return reply(await send(legacy, req, body), "legacy", "fallback")
                return Response(status_code=502, content=b'{"detail":"new service failed; write not retried"}',
                                media_type="application/json", headers={"X-Served-By": "none", "X-Route-Reason": "no-retry-for-writes"})

        r = await send(legacy, req, body)
        if target == "shadow" and req.method in IDEMPOTENT:        # never replay writes into a second system
            t = asyncio.create_task(shadow_compare(req, body, resource, r))
            pending.add(t); t.add_done_callback(pending.discard)
        return reply(r, "legacy", reason)

    return app


def build_from_env() -> FastAPI:
    """uvicorn --factory proxy:build_from_env  (LEGACY_URL, USERS_URL, ORDERS_URL, ROUTES_FILE)"""
    legacy = httpx.AsyncClient(base_url=os.environ["LEGACY_URL"], timeout=3)
    new = {"users": httpx.AsyncClient(base_url=os.environ["USERS_URL"], timeout=3),
           "orders": httpx.AsyncClient(base_url=os.environ["ORDERS_URL"], timeout=3)}
    return create_proxy(ConfigSource(os.environ.get("ROUTES_FILE", "routes.json")).get, legacy, new)
