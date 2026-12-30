"""ShadowMirror: copy live traffic to a new version and compare, without risk to users.

The client always gets the PRIMARY response. A copy of the request is queued and
sent to the SHADOW afterwards; its response is only compared and counted. Rules:
- the shadow can never slow down or fail the user (bounded queue, timeout, errors swallowed);
- when the queue is full, mirrored work is DROPPED, not buffered without limit;
- only safe methods are mirrored by default (a mirrored POST would double-charge, double-send...);
- credentials are stripped from the copy so a half-trusted shadow never sees them.
"""
from __future__ import annotations

import asyncio
import json
import random
from collections import deque
from dataclasses import dataclass, field
from typing import Awaitable, Callable


@dataclass(frozen=True)
class Req:
    method: str
    path: str
    headers: dict[str, str] = field(default_factory=dict)
    body: bytes = b""


@dataclass(frozen=True)
class Resp:
    status: int
    body: bytes = b""
    headers: dict[str, str] = field(default_factory=dict)


Handler = Callable[[Req], Awaitable[Resp]]
SENSITIVE = frozenset({"authorization", "cookie", "proxy-authorization", "x-api-key"})


def _strip(d: object, ignore: frozenset[str]):
    """Drop volatile fields (timestamps, request ids) anywhere in a JSON value."""
    if isinstance(d, dict):
        return {k: _strip(v, ignore) for k, v in d.items() if k not in ignore}
    if isinstance(d, list):
        return [_strip(v, ignore) for v in d]
    return d


def compare(a: Resp, b: Resp, ignore: frozenset[str] = frozenset()) -> str | None:
    """Return None when equivalent, else a short reason."""
    if a.status != b.status:
        return f"status {a.status} != {b.status}"
    try:
        ja, jb = json.loads(a.body), json.loads(b.body)
    except (ValueError, UnicodeDecodeError):
        return None if a.body == b.body else "body bytes differ"
    return None if _strip(ja, ignore) == _strip(jb, ignore) else "json body differs"


@dataclass
class Stats:
    primary_calls: int = 0
    sampled_out: int = 0
    skipped_method: int = 0
    queued: int = 0
    dropped_queue_full: int = 0
    compared: int = 0
    matches: int = 0
    mismatches: int = 0
    shadow_errors: int = 0
    shadow_timeouts: int = 0


class Mirror:
    def __init__(self, primary: Handler, shadow: Handler, *, sample_rate: float = 1.0,
                 queue_size: int = 100, workers: int = 2, timeout: float = 1.0,
                 methods: frozenset[str] = frozenset({"GET", "HEAD"}),
                 ignore_fields: frozenset[str] = frozenset(), rng: random.Random | None = None,
                 max_diffs: int = 50) -> None:
        if not 0.0 <= sample_rate <= 1.0:
            raise ValueError("sample_rate must be in [0, 1]")
        if queue_size < 1 or workers < 1 or timeout <= 0:
            raise ValueError("queue_size, workers must be >= 1 and timeout > 0")
        self.primary, self.shadow = primary, shadow
        self.sample_rate, self.timeout = sample_rate, timeout
        self.methods, self.ignore = frozenset(m.upper() for m in methods), ignore_fields
        self.rng = rng or random.Random()
        self.stats = Stats()
        self.diffs: deque[dict] = deque(maxlen=max_diffs)
        self._q: asyncio.Queue[tuple[Req, Resp]] = asyncio.Queue(maxsize=queue_size)
        self._workers_n = workers
        self._tasks: list[asyncio.Task] = []

    async def start(self) -> None:
        self._tasks = [asyncio.create_task(self._worker()) for _ in range(self._workers_n)]

    async def stop(self, drain: bool = True) -> None:
        if drain:
            await self._q.join()
        for t in self._tasks:
            t.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        self._tasks = []

    async def handle(self, req: Req) -> Resp:
        """The user-facing call. Exceptions from the primary propagate; nothing from the shadow can."""
        self.stats.primary_calls += 1
        resp = await self.primary(req)
        if req.method.upper() not in self.methods:
            self.stats.skipped_method += 1
        elif self.rng.random() >= self.sample_rate:
            self.stats.sampled_out += 1
        else:
            copy = Req(req.method, req.path, {k: v for k, v in req.headers.items() if k.lower() not in SENSITIVE}, req.body)
            try:
                self._q.put_nowait((copy, resp))
                self.stats.queued += 1
            except asyncio.QueueFull:
                self.stats.dropped_queue_full += 1
        return resp

    async def _worker(self) -> None:
        while True:
            req, primary_resp = await self._q.get()
            try:
                shadow_resp = await asyncio.wait_for(self.shadow(req), self.timeout)
            except asyncio.TimeoutError:
                self.stats.shadow_timeouts += 1
            except Exception:
                self.stats.shadow_errors += 1
            else:
                self.stats.compared += 1
                why = compare(primary_resp, shadow_resp, self.ignore)
                if why is None:
                    self.stats.matches += 1
                else:
                    self.stats.mismatches += 1
                    self.diffs.append({"path": req.path, "why": why,
                                       "primary": primary_resp.body[:200], "shadow": shadow_resp.body[:200]})
            finally:
                self._q.task_done()
