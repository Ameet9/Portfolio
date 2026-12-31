"""Tiny FastAPI front for one App instance (the traffic generator calls the same code in-process; this is the HTTP face)."""
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from zerodowntime import App


class UserIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)


def create_app(core: App) -> FastAPI:
    api = FastAPI(title="zero-downtime demo")

    @api.put("/users/{uid}")
    def put_user(uid: int, body: UserIn) -> dict:
        core.write(uid, body.name)
        return {"id": uid, "version": core.version}

    @api.get("/users/{uid}")
    def get_user(uid: int) -> dict:
        v = core.read(uid)
        if v is None:
            raise HTTPException(404, "not found")
        return {"id": uid, "name": v, "version": core.version}
    return api
