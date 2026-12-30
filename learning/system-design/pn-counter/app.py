"""One PN-Counter replica over HTTP. Run several on different ports and POST /merge between them.
Mutating endpoints and /state require a bearer token (REPLICA_TOKEN, >=16 chars) shared by the replicas."""
import hmac
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from pncounter import PNCounter


class Amount(BaseModel):
    n: int = Field(default=1, ge=0, le=10**9)


def create_app(replica_id: str, token: str) -> FastAPI:
    if len(token) < 16:
        raise ValueError("token must be at least 16 characters")
    counter = PNCounter(replica_id)
    app = FastAPI(title=f"pn-counter {replica_id}", docs_url=None, redoc_url=None)

    def auth(authorization: str | None = Header(default=None)) -> None:
        if not authorization or not authorization.startswith("Bearer ") or not hmac.compare_digest(authorization[7:].encode(), token.encode()):
            raise HTTPException(401, "unauthorized")

    @app.post("/increment", dependencies=[Depends(auth)])
    def inc(a: Amount = Amount()):
        counter.increment(a.n); return {"value": counter.value}

    @app.post("/decrement", dependencies=[Depends(auth)])
    def dec(a: Amount = Amount()):
        counter.decrement(a.n); return {"value": counter.value}

    @app.get("/value")
    def value():
        return {"replica": replica_id, "value": counter.value}

    @app.get("/state", dependencies=[Depends(auth)])
    def state():
        return counter.state()

    @app.post("/merge", dependencies=[Depends(auth)])
    def merge(body: dict):
        try:
            counter.merge(body)
        except ValueError as e:
            raise HTTPException(422, str(e))
        return {"value": counter.value}

    return app


def app_from_env() -> FastAPI:
    return create_app(os.environ["REPLICA_ID"], os.environ["REPLICA_TOKEN"])
