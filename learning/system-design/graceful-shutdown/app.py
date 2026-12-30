import asyncio
import os

from fastapi import FastAPI, Response

from graceful import GracefulShutdown, InflightMiddleware


def create_app(state: GracefulShutdown, slow_s: float | None = None) -> FastAPI:
    slow = float(os.environ.get("SLOW_S", "3")) if slow_s is None else slow_s
    app = FastAPI()

    @app.get("/slow")
    async def slow_endpoint():
        await asyncio.sleep(slow)                    # stands in for real work
        return {"done": True}

    @app.get("/healthz/live")                        # liveness: "restart me?"  stays 200 while draining
    async def live():
        return {"alive": True}

    @app.get("/healthz/ready")                       # readiness: "send me traffic?"  flips FIRST on SIGTERM
    async def ready(response: Response):
        if not state.ready:
            response.status_code = 503
        return {"ready": state.ready, "inflight": state.inflight}

    app.add_middleware(InflightMiddleware, state=state)
    return app
