"""POST /next-id -> {"id": "<decimal string>"}. Ids are returned as STRINGS: JavaScript numbers lose precision above 2^53.
Worker id comes from the environment (a StatefulSet pod ordinal in Kubernetes), never from the client."""
import hmac
import os
import re

from fastapi import Depends, FastAPI, Header, HTTPException

from snowid import SnowflakeGenerator, decode


def create_app(gen: SnowflakeGenerator, token: str) -> FastAPI:
    if len(token) < 16:
        raise ValueError("token must be at least 16 characters")
    app = FastAPI(title="SnowID", docs_url=None, redoc_url=None)

    def auth(authorization: str | None = Header(default=None)) -> None:
        if not authorization or not authorization.startswith("Bearer ") or not hmac.compare_digest(authorization[7:].encode(), token.encode()):
            raise HTTPException(401, "unauthorized")

    @app.post("/next-id", dependencies=[Depends(auth)])
    def next_id():
        return {"id": str(gen.next_id())}

    @app.get("/decode/{id_}", dependencies=[Depends(auth)])
    def decode_id(id_: str):
        if not re.fullmatch(r"[0-9]{1,19}", id_):
            raise HTTPException(422, "id must be a decimal integer")
        try:
            d = decode(int(id_), gen.epoch_ms)
        except ValueError as e:
            raise HTTPException(422, str(e))
        return {"timestamp_ms": d.timestamp_ms, "worker_id": d.worker_id, "sequence": d.sequence}

    return app


def worker_id_from_hostname(hostname: str) -> int:
    """StatefulSet pods are named <name>-<ordinal>; the ordinal is a stable, unique worker id."""
    m = re.fullmatch(r".+-(\d+)", hostname)
    if not m:
        raise ValueError(f"cannot derive an ordinal from hostname {hostname!r}")
    return int(m.group(1))


def app_from_env() -> FastAPI:
    wid = int(os.environ["WORKER_ID"]) if "WORKER_ID" in os.environ else worker_id_from_hostname(os.environ["HOSTNAME"])
    return create_app(SnowflakeGenerator(wid), os.environ["SNOWID_TOKEN"])
