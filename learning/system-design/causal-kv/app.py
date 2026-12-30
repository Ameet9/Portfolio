"""One CausalKV node as a FastAPI app. Every endpoint, including replication, needs the cluster token."""
from __future__ import annotations

import hmac
import os
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel

from causalkv import InvalidInput, Store, Version, validate_clock


class PutBody(BaseModel):
    value: Any
    context: dict[str, int] | None = None     # the clock returned by the last GET of this key


class VersionBody(BaseModel):
    value: Any
    clock: dict[str, int]


class ReplicateBody(BaseModel):
    versions: dict[str, list[VersionBody]]


def create_app(node_id: str, token: str) -> FastAPI:
    if len(token) < 16:
        raise ValueError("cluster token must be at least 16 characters")
    store = Store(node_id)
    app = FastAPI(title=f"CausalKV node {node_id}")
    app.state.store = store

    def auth(authorization: str = Header(default="")) -> None:
        scheme, _, supplied = authorization.partition(" ")
        if scheme != "Bearer" or not hmac.compare_digest(supplied.strip().encode(), token.encode()):
            raise HTTPException(401, "unauthorized")

    def bad(e: InvalidInput):
        raise HTTPException(422, str(e))

    @app.put("/keys/{key}", dependencies=[Depends(auth)])
    def put(key: str, body: PutBody):
        try:
            clock = store.put(key, body.value, body.context)
        except InvalidInput as e:
            bad(e)
        return {"node": node_id, "clock": clock}

    @app.get("/keys/{key}", dependencies=[Depends(auth)])
    def get(key: str):
        try:
            versions, context = store.get(key)
        except InvalidInput as e:
            bad(e)
        return {"node": node_id, "versions": [v.to_json() for v in versions], "context": context,
                "conflict": len(versions) > 1}

    @app.get("/replicate", dependencies=[Depends(auth)])
    def dump():
        return {"versions": {k: [v.to_json() for v in vs] for k, vs in store.snapshot().items()}}

    @app.post("/replicate", dependencies=[Depends(auth)])
    def receive(body: ReplicateBody):
        try:
            for key, vs in body.versions.items():
                store.receive(key, [Version.of(v.value, validate_clock(v.clock)) for v in vs])
        except InvalidInput as e:
            bad(e)
        return {"node": node_id, "keys": len(body.versions)}

    return app


if __name__ == "__main__":      # pragma: no cover
    import sys
    import uvicorn
    uvicorn.run(create_app(sys.argv[1], os.environ.get("CAUSALKV_TOKEN", "")), host="127.0.0.1", port=int(sys.argv[2]))
