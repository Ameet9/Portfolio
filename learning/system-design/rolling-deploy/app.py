"""Tiny service for rollout experiments. VERSION and STARTUP_DELAY_S come from the environment.
/healthz = liveness (process is alive), /ready = readiness (warmed up), /version = who answered."""
from __future__ import annotations

import os
import time

from fastapi import FastAPI, Response

VERSION = os.environ.get("VERSION", "v1")
STARTUP_DELAY_S = float(os.environ.get("STARTUP_DELAY_S", "5"))


def create_app(clock=time.monotonic, delay_s: float = STARTUP_DELAY_S, version: str = VERSION) -> FastAPI:
    app = FastAPI()
    started = clock()

    @app.get("/healthz")
    def healthz() -> dict:
        return {"status": "alive"}               # never depends on warm-up or dependencies

    @app.get("/ready")
    def ready(response: Response) -> dict:
        if clock() - started < delay_s:
            response.status_code = 503           # alive but still warming up: take out of rotation, don't restart
            return {"status": "warming"}
        return {"status": "ready"}

    @app.get("/version")
    def get_version(response: Response) -> dict:
        if clock() - started < delay_s:           # models "traffic hit a pod that wasn't ready"
            response.status_code = 503
            return {"error": "not ready"}
        return {"version": version}

    return app


app = create_app()
