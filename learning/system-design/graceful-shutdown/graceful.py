"""Graceful shutdown for an ASGI service, the way Kubernetes needs it.

Pod termination, in order:  (1) pod marked Terminating, endpoints start being removed   (2) SIGTERM is sent
   (3) wait terminationGracePeriodSeconds (default 30 s)   (4) SIGKILL.
Steps 1 and 2 happen concurrently, so for a moment the Service can still route to a pod that has already
been told to stop. That race is why naive services drop requests. Our answer:

   SIGTERM -> readiness goes 503 at once, but KEEP SERVING for `drain_delay` (let the routers notice)
           -> wait until in-flight requests reach 0, or `max_wait` runs out
           -> only then stop listening and exit 0.
"""
from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Awaitable, Callable


@dataclass
class GracefulShutdown:
    drain_delay: float = 2.0          # keep serving this long after SIGTERM so routers can stop sending
    max_wait: float = 10.0            # hard bound on waiting for stragglers; never wait forever
    poll: float = 0.05
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep
    clock: Callable[[], float] = time.monotonic
    ready: bool = True
    inflight: int = 0
    started_at: float | None = None
    outcome: str | None = None        # "drained" | "timeout" once finished
    abandoned: int = 0                # requests still running when we gave up
    _task: asyncio.Task | None = field(default=None, repr=False)

    @property
    def draining(self) -> bool:
        return self.started_at is not None

    async def drain(self, stop: Callable[[], None]) -> str:
        """The whole sequence. `stop` asks the server to close its listener and exit."""
        if self.draining:                                   # a repeated SIGTERM must not restart or skip steps
            return self.outcome or "draining"
        self.started_at = self.clock()
        self.ready = False                                  # step 1: FIRST, before anything else
        await self.sleep(self.drain_delay)                  # step 2: keep serving while routers catch up
        deadline = self.clock() + self.max_wait
        while self.inflight > 0 and self.clock() < deadline:    # step 3: wait for in-flight work, bounded
            await self.sleep(self.poll)
        self.abandoned = self.inflight
        self.outcome = "drained" if self.inflight == 0 else "timeout"
        stop()                                              # step 4: now close the listener and exit
        return self.outcome

    def begin(self, stop: Callable[[], None]) -> None:
        """Signal-handler entry point. Idempotent; must be called on the event loop."""
        if self._task is None:
            self._task = asyncio.ensure_future(self.drain(stop))


class InflightMiddleware:
    """Pure ASGI middleware: counts HTTP requests from first byte to last. Counting in `finally` means a
    handler that raises or a client that disconnects can never leave the counter stuck above zero."""

    def __init__(self, app, state: GracefulShutdown) -> None:
        self.app, self.state = app, state

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        self.state.inflight += 1

        async def send_wrapper(message):
            if message["type"] == "http.response.start" and self.state.draining:
                message.setdefault("headers", [])
                message["headers"] = list(message["headers"]) + [(b"connection", b"close")]   # nudge keep-alive clients away
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            self.state.inflight -= 1
