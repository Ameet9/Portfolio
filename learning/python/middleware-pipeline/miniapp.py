"""A tiny framework core that shows how middleware chains work (Chain of Responsibility)."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Callable

Request = dict
Response = dict
Handler = Callable[[Request], Response]
Middleware = Callable[[Request, Handler], Response]


def build_chain(middlewares: list[Middleware], final_handler: Handler) -> Handler:
    """Wrap final_handler in middlewares so middlewares[0] runs first.

    Built backwards so each layer's `next` is the layer after it. The factory
    function binds `nxt` and `mw` per iteration; a bare lambda in the loop would
    late-bind and every layer would call the last middleware (classic Python bug).
    """

    def wrap(mw: Middleware, nxt: Handler) -> Handler:
        return lambda req: mw(req, nxt)

    handler = final_handler
    for mw in reversed(middlewares):
        handler = wrap(mw, handler)
    return handler


class MiniApp:
    def __init__(self) -> None:
        self.routes: dict[tuple[str, str], Handler] = {}
        self.middlewares: list[Middleware] = []

    def route(self, method: str, path: str) -> Callable[[Handler], Handler]:
        def register(fn: Handler) -> Handler:
            self.routes[(method.upper(), path)] = fn
            return fn
        return register

    def use(self, middleware: Middleware) -> None:
        self.middlewares.append(middleware)

    def _dispatch(self, req: Request) -> Response:
        handler = self.routes.get((req["method"], req["path"]))
        if handler is None:
            return {"status": 404, "body": "not found"}
        return handler(req)

    def handle_request(self, method: str, path: str, headers: dict | None = None,
                       ip: str = "127.0.0.1", body: object = None) -> Response:
        req: Request = {"method": method.upper(), "path": path,
                        "headers": headers or {}, "ip": ip, "body": body}
        return build_chain(self.middlewares, self._dispatch)(req)


# ---- middlewares -----------------------------------------------------------

def logging_middleware(log: list[str] | None = None) -> Middleware:
    """Logs after the response so the status code is known (wraps both directions)."""
    def mw(req: Request, nxt: Handler) -> Response:
        resp = nxt(req)
        line = f"{req['method']} {req['path']} -> {resp['status']}"
        (log.append(line) if log is not None else print(line))
        return resp
    return mw


def auth_middleware(token: str = "secret") -> Middleware:
    """Short-circuits with 401 without ever calling the route handler."""
    def mw(req: Request, nxt: Handler) -> Response:
        if req["headers"].get("Authorization") != f"Bearer {token}":
            return {"status": 401, "body": "unauthorized"}
        return nxt(req)
    return mw


def rate_limit_middleware(limit: int = 5, window_s: float = 10.0,
                          clock: Callable[[], float] = time.monotonic) -> Middleware:
    """Sliding-window-log limiter per client IP (clock is injectable for tests)."""
    hits: dict[str, deque] = defaultdict(deque)

    def mw(req: Request, nxt: Handler) -> Response:
        now, q = clock(), hits[req["ip"]]
        while q and now - q[0] >= window_s:
            q.popleft()
        if len(q) >= limit:
            return {"status": 429, "body": "too many requests"}
        q.append(now)
        return nxt(req)
    return mw
