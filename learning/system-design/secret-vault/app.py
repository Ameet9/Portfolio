"""FastAPI front for the vault. Every endpoint requires a Bearer token (AGENTS.md: no unauthenticated
endpoints unless explicitly public). The token comes from the environment, never from code."""
from __future__ import annotations

import asyncio
import hmac
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from vault import MAX_TTL, MIN_TTL, Lease, LeaseError, Vault


class IssueBody(BaseModel):
    ttl_seconds: int = Field(ge=MIN_TTL, le=MAX_TTL)


class RenewBody(BaseModel):
    ttl_seconds: int | None = Field(default=None, ge=MIN_TTL, le=MAX_TTL)


def _view(lease: Lease, now: float) -> dict:
    return {"lease_id": lease.lease_id, "username": lease.username, "state": lease.state(now),
            "ttl_seconds": lease.ttl_seconds, "expires_in": max(0.0, round(lease.expires_at - now, 3))}


def create_app(vault: Vault, token: str, sweep_interval: float | None = 2.0) -> FastAPI:
    if not token or len(token) < 16:
        raise ValueError("an access token of at least 16 characters is required")

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        async def loop():
            while True:
                vault.sweep()
                await asyncio.sleep(sweep_interval)
        task = asyncio.create_task(loop()) if sweep_interval else None
        yield
        if task:
            task.cancel()

    app = FastAPI(title="SecretVault", lifespan=lifespan)

    def auth(authorization: str = Header(default="")) -> None:
        scheme, _, supplied = authorization.partition(" ")
        if scheme != "Bearer" or not hmac.compare_digest(supplied.strip().encode(), token.encode()):
            raise HTTPException(401, "unauthorized")

    def lease_or_error(fn, *a):
        try:
            return fn(*a)
        except LeaseError as e:
            raise HTTPException(404 if e.code == "not_found" else 410, "no such lease" if e.code == "not_found" else "lease expired or revoked")

    @app.post("/secrets/issue", status_code=201, dependencies=[Depends(auth)])
    def issue(body: IssueBody):
        lease, password = vault.issue(body.ttl_seconds)
        return {**_view(lease, vault.clock()), "password": password}      # the only time it is ever shown

    @app.post("/secrets/renew/{lease_id}", dependencies=[Depends(auth)])
    def renew(lease_id: str, body: RenewBody | None = None):
        lease = lease_or_error(vault.renew, lease_id, body.ttl_seconds if body else None)
        return _view(lease, vault.clock())

    @app.post("/secrets/revoke/{lease_id}", dependencies=[Depends(auth)])
    def revoke(lease_id: str):
        return _view(lease_or_error(vault.revoke, lease_id), vault.clock())

    @app.get("/secrets/leases", dependencies=[Depends(auth)])
    def leases():
        now = vault.clock()
        return [_view(l, now) for l in vault.list_leases()]

    return app


if __name__ == "__main__":      # pragma: no cover
    import uvicorn
    tok = os.environ.get("SECRETVAULT_TOKEN", "")
    uvicorn.run(create_app(Vault(), tok), host="127.0.0.1", port=8451)
