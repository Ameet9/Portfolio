"""FlagForge HTTP API. Data plane: GET /evaluate (public, cached, hot). Control plane: /flags* (token-protected)."""
from __future__ import annotations

import hmac
import os
import re
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Path, Query
from pydantic import BaseModel, ConfigDict, Field

from cache import FlagCache
from evaluator import Flag, evaluate
from store import FlagExists, FlagMissing, FlagStore

KEY = r"^[a-z0-9][a-z0-9._-]{0,63}$"
USER = r"^[A-Za-z0-9_.@:+-]{1,128}$"
MAX_ALLOWLIST = 10_000
FlagKey = Path(pattern=KEY)          # module level so FastAPI can resolve the annotations


class FlagIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: str = Field(pattern=KEY)
    enabled: bool = False
    rollout_percentage: int = Field(0, ge=0, le=100)
    user_allowlist: list[Annotated[str, Field(pattern=USER)]] = Field(default_factory=list, max_length=MAX_ALLOWLIST)


class FlagPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool | None = None
    rollout_percentage: int | None = Field(None, ge=0, le=100)
    user_allowlist: list[Annotated[str, Field(pattern=USER)]] | None = Field(None, max_length=MAX_ALLOWLIST)


def _dump(f: Flag) -> dict:
    return {"key": f.key, "enabled": f.enabled, "rollout_percentage": f.rollout_percentage,
            "user_allowlist": list(f.user_allowlist), "killed": f.killed, "version": f.version}


def create_app(store: FlagStore | None = None, admin_token: str | None = None, cache_ttl: float = 5.0,
               cache: FlagCache | None = None) -> FastAPI:
    token = admin_token if admin_token is not None else os.environ.get("FLAGFORGE_ADMIN_TOKEN", "")
    if len(token) < 16:                                    # fail fast: never run the control plane unprotected
        raise RuntimeError("set FLAGFORGE_ADMIN_TOKEN (at least 16 characters) before starting")
    store = store or FlagStore(os.environ.get("FLAGFORGE_DB", "flags.sqlite"))
    cache = cache or FlagCache(store.get, ttl=cache_ttl)
    app = FastAPI(title="FlagForge")
    app.state.store, app.state.cache = store, cache

    def admin(x_admin_token: str = Header(default="")) -> None:
        if not hmac.compare_digest(x_admin_token.encode(), token.encode()):       # constant-time compare
            raise HTTPException(401, "missing or invalid X-Admin-Token")

    Auth = Depends(admin)

    # ---- data plane: hot path ----
    @app.get("/evaluate/{flag_key}")
    def evaluate_flag(flag_key: Annotated[str, FlagKey], user_id: Annotated[str, Query(pattern=USER)]) -> dict:
        result, reason = evaluate(cache.get(flag_key), user_id)
        return {"flag": flag_key, "user_id": user_id, "enabled": result, "reason": reason}

    # ---- control plane: cold path ----
    @app.post("/flags", status_code=201, dependencies=[Auth])
    def create_flag(body: FlagIn) -> dict:
        try:
            flag = store.create(body.key, body.enabled, body.rollout_percentage, body.user_allowlist)
        except FlagExists:
            raise HTTPException(409, "flag already exists")
        cache.invalidate(body.key)                          # a cached "not_found" must not outlive the creation
        return _dump(flag)

    @app.get("/flags", dependencies=[Auth])
    def list_flags() -> list[dict]:
        return [_dump(f) for f in store.list()]

    @app.get("/flags/{flag_key}", dependencies=[Auth])
    def get_flag(flag_key: Annotated[str, FlagKey]) -> dict:
        flag = store.get(flag_key)
        if flag is None:
            raise HTTPException(404, "no such flag")
        return _dump(flag)

    @app.patch("/flags/{flag_key}", dependencies=[Auth])
    def patch_flag(flag_key: Annotated[str, FlagKey], body: FlagPatch) -> dict:
        try:
            flag = store.update(flag_key, **body.model_dump(exclude_none=True))
        except FlagMissing:
            raise HTTPException(404, "no such flag")
        cache.invalidate(flag_key)
        return _dump(flag)

    @app.post("/flags/{flag_key}/kill", dependencies=[Auth])
    def kill(flag_key: Annotated[str, FlagKey]) -> dict:
        """Emergency off. Writes the DB and drops this process's cache entry so the next evaluation sees it at once.
        (Other app instances only learn after their TTL unless you add pub/sub; see README.)"""
        try:
            flag = store.update(flag_key, killed=True)
        except FlagMissing:
            raise HTTPException(404, "no such flag")
        cache.invalidate(flag_key)
        return _dump(flag)

    @app.post("/flags/{flag_key}/revive", dependencies=[Auth])
    def revive(flag_key: Annotated[str, FlagKey]) -> dict:
        try:
            flag = store.update(flag_key, killed=False)
        except FlagMissing:
            raise HTTPException(404, "no such flag")
        cache.invalidate(flag_key)
        return _dump(flag)

    return app
