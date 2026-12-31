import math
from collections.abc import Callable

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from windowguard import client_key


def create_app(limiter, fail_open: bool = True) -> FastAPI:
    """`limiter.check(client)` is blocking (redis-py), so the middleware runs it in the threadpool."""
    from starlette.concurrency import run_in_threadpool

    app = FastAPI()

    @app.middleware("http")
    async def rate_limit(request: Request, call_next: Callable):
        key = client_key({k.lower(): v for k, v in request.headers.items()}, request.client.host if request.client else None)
        try:
            d = await run_in_threadpool(limiter.check, key)
        except Exception:  # the limiter's store is down: fail open (availability) or closed (protection)
            if fail_open:
                response = await call_next(request)
                response.headers["X-RateLimit-Degraded"] = "store-unavailable"
                return response
            return JSONResponse({"detail": "rate limiter unavailable"}, status_code=503)
        if not d.allowed:
            return JSONResponse({"detail": "rate limit exceeded"}, status_code=429,
                                headers={"Retry-After": str(max(1, math.ceil(d.retry_after)))})
        response = await call_next(request)
        response.headers["X-RateLimit-Remaining"] = str(d.remaining)
        return response

    @app.get("/work")
    def work() -> dict[str, bool]:
        return {"ok": True}

    return app
