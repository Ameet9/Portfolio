"""HTTP front for the registry + an asyncio sweeper task."""
from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from registry import Registry

NAME = r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$"


class RegisterIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    service: str = Field(pattern=NAME)
    host: str = Field(pattern=r"^[A-Za-z0-9.\-:]{1,253}$")          # hostname or IP, no URL syntax, no spaces
    port: int = Field(ge=1, le=65535)
    instance_id: str | None = Field(default=None, pattern=NAME)


def create_app(ttl: float | None = None, sweep_interval: float = 3.0, registry: Registry | None = None) -> FastAPI:
    reg = registry or Registry(ttl=float(os.environ.get("REGISTRY_TTL", "15")) if ttl is None else ttl)

    async def sweeper() -> None:
        while True:
            await asyncio.sleep(sweep_interval)
            reg.sweep()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        task = asyncio.create_task(sweeper())
        yield
        task.cancel()

    app = FastAPI(title="mini service registry", lifespan=lifespan)
    app.state.registry = reg

    @app.post("/register", status_code=201)
    def register(body: RegisterIn) -> dict:
        try:
            inst = reg.register(body.service, body.host, body.port, body.instance_id)
        except ValueError as e:
            raise HTTPException(409, str(e))
        return {"instance_id": inst.id, "ttl_seconds": reg.ttl}

    @app.post("/heartbeat/{instance_id}")
    def heartbeat(instance_id: str) -> dict:
        if not reg.heartbeat(instance_id):
            raise HTTPException(404, "unknown or expired instance: register again")
        return {"ok": True}

    @app.delete("/deregister/{instance_id}")
    def deregister(instance_id: str) -> dict:
        if not reg.deregister(instance_id):
            raise HTTPException(404, "unknown instance")
        return {"ok": True}

    @app.get("/discover/{service}")
    def discover(service: str) -> dict:
        return {"service": service, "instances": [
            {"instance_id": i.id, "host": i.host, "port": i.port} for i in reg.discover(service)]}

    @app.get("/services")
    def services() -> dict:
        return reg.summary()

    return app
