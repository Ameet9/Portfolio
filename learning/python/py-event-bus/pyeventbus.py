"""PyEventBus: a decorator-based pub/sub bus with sync + async handlers, wildcard topics and error isolation.

    bus = EventBus()

    @bus.on("user.created")          # exact topic
    def welcome(payload): ...

    @bus.on("user.*")                # fnmatch-style wildcard, matches ONE OR MORE chars per segment glob rules (see below)
    async def audit(payload): ...

    bus.publish("user.created", {...})          # sync call: sync handlers run now; coroutine handlers need a running loop (see publish)
    await bus.publish_async("user.created", {...})   # runs sync handlers inline and awaits coroutine handlers concurrently

Design choices (each is tested):
* Handlers for a topic run in priority order (higher first), then registration order.
* A handler that raises is logged + recorded in `bus.errors`; the others still run (error isolation).
* Topic matching: exact, or fnmatch on the whole topic string, so "user.*" matches "user.created" AND "user.profile.updated"
  (fnmatch's `*` crosses dots). `match_mode="segment"` makes `*` match exactly one dot-separated segment and `#` match the rest.
"""
from __future__ import annotations

import asyncio
import fnmatch
import inspect
import logging
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

log = logging.getLogger("pyeventbus")


@dataclass(order=False)
class _Sub:
    pattern: str
    fn: Callable[..., Any]
    priority: int
    seq: int
    once: bool = False
    is_async: bool = field(init=False)

    def __post_init__(self) -> None:
        self.is_async = inspect.iscoroutinefunction(self.fn)


@dataclass
class HandlerError:
    topic: str
    handler: str
    error: BaseException


def _segment_match(pattern: str, topic: str) -> bool:
    p, t = pattern.split("."), topic.split(".")
    for i, seg in enumerate(p):
        if seg == "#":
            return i == len(p) - 1                       # '#' only valid last: swallows the rest (zero or more)
        if i >= len(t):
            return False
        if seg != "*" and seg != t[i]:
            return False
    return len(p) == len(t)


class EventBus:
    def __init__(self, match_mode: str = "glob") -> None:
        if match_mode not in ("glob", "segment"):
            raise ValueError("match_mode must be 'glob' or 'segment'")
        self._mode = match_mode
        self._subs: list[_Sub] = []
        self._seq = 0
        self.errors: list[HandlerError] = []

    # ------------------------------------------------------------ registration
    def on(self, pattern: str, *, priority: int = 0, once: bool = False):
        """Decorator factory: returns the ORIGINAL function unchanged so it stays directly callable/testable."""
        if not pattern:
            raise ValueError("topic pattern must be non-empty")

        def deco(fn: Callable[..., Any]) -> Callable[..., Any]:
            self.subscribe(pattern, fn, priority=priority, once=once)
            return fn
        return deco

    def subscribe(self, pattern: str, fn: Callable[..., Any], *, priority: int = 0, once: bool = False) -> Callable[[], None]:
        if not pattern:
            raise ValueError("topic pattern must be non-empty")
        self._seq += 1
        sub = _Sub(pattern, fn, priority, self._seq, once)
        self._subs.append(sub)

        def unsubscribe() -> None:
            if sub in self._subs:
                self._subs.remove(sub)
        return unsubscribe

    def off(self, pattern: str, fn: Optional[Callable[..., Any]] = None) -> int:
        before = len(self._subs)
        self._subs = [s for s in self._subs if not (s.pattern == pattern and (fn is None or s.fn is fn))]
        return before - len(self._subs)

    # ------------------------------------------------------------ matching
    def _matches(self, pattern: str, topic: str) -> bool:
        if pattern == topic:
            return True
        return fnmatch.fnmatchcase(topic, pattern) if self._mode == "glob" else _segment_match(pattern, topic)

    def handlers_for(self, topic: str) -> list[_Sub]:
        subs = [s for s in self._subs if self._matches(s.pattern, topic)]
        return sorted(subs, key=lambda s: (-s.priority, s.seq))

    # ------------------------------------------------------------ publishing
    def _record(self, topic: str, sub: _Sub, exc: BaseException) -> None:
        name = getattr(sub.fn, "__qualname__", repr(sub.fn))
        self.errors.append(HandlerError(topic, name, exc))
        log.error("handler %s failed on %r: %r", name, topic, exc)

    def _take(self, topic: str) -> list[_Sub]:
        subs = self.handlers_for(topic)
        for s in subs:
            if s.once and s in self._subs:
                self._subs.remove(s)                       # remove BEFORE running so a re-entrant publish can't fire it twice
        return subs

    def publish(self, topic: str, payload: Any = None) -> int:
        """Synchronous publish. Sync handlers run inline. Coroutine handlers are scheduled on the running loop if there
        is one (fire-and-forget, errors still recorded), otherwise run to completion with asyncio.run().
        Returns the number of handlers invoked (or scheduled)."""
        subs = self._take(topic)
        loop = _running_loop()
        for s in subs:
            try:
                if s.is_async:
                    if loop is not None:
                        task = loop.create_task(s.fn(payload))
                        task.add_done_callback(lambda t, s=s: self._on_task_done(topic, s, t))
                    else:
                        asyncio.run(s.fn(payload))
                else:
                    s.fn(payload)
            except Exception as exc:                        # noqa: BLE001 - isolation is the point
                self._record(topic, s, exc)
        return len(subs)

    def _on_task_done(self, topic: str, sub: _Sub, task: "asyncio.Task[Any]") -> None:
        if task.cancelled():
            return
        exc = task.exception()
        if exc is not None:
            self._record(topic, sub, exc)

    async def publish_async(self, topic: str, payload: Any = None) -> int:
        """Run sync handlers inline, in priority order; await coroutine handlers concurrently. Never raises for handler errors."""
        subs = self._take(topic)
        pending: list[tuple[_Sub, Any]] = []
        for s in subs:
            if s.is_async:
                pending.append((s, s.fn(payload)))
            else:
                try:
                    s.fn(payload)
                except Exception as exc:                    # noqa: BLE001
                    self._record(topic, s, exc)
        results = await asyncio.gather(*(c for _, c in pending), return_exceptions=True)
        for (s, _), r in zip(pending, results):
            if isinstance(r, Exception):
                self._record(topic, s, r)
            elif isinstance(r, BaseException):
                raise r                                      # CancelledError etc. must propagate
        return len(subs)

    def publish_batch(self, events: list[tuple[str, Any]]) -> int:
        """Publish many events in order; returns total handler invocations."""
        return sum(self.publish(t, p) for t, p in events)


def _running_loop() -> Optional[asyncio.AbstractEventLoop]:
    try:
        return asyncio.get_running_loop()
    except RuntimeError:
        return None
