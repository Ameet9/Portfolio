"""PulseFeed core: an in-process event bus + Server-Sent-Events framing with replay, heartbeat and slow-consumer protection.

SSE wire format (text/event-stream, UTF-8):
    id: 42
    event: price          (optional)
    data: line one
    data: line two        (one `data:` line per line of payload)
    <blank line>          (ends the event)
A line starting with ':' is a comment; we use it as a heartbeat so proxies don't close an idle connection.
"""
from __future__ import annotations

import asyncio
import collections
from dataclasses import dataclass
from typing import AsyncIterator, Deque, Optional

MAX_DATA_BYTES = 8_192
MAX_EVENT_NAME = 64


@dataclass(frozen=True)
class Event:
    id: int
    data: str
    event: Optional[str] = None


def format_event(ev: Event) -> str:
    """Serialise one event. Newlines in `data` become multiple data: lines; CR/LF in the event name are rejected
    (otherwise a caller could inject extra fields or fake events into the stream)."""
    out = [f"id: {ev.id}"]
    if ev.event is not None:
        if any(c in ev.event for c in "\r\n") or not ev.event:
            raise ValueError("invalid event name")
        out.append(f"event: {ev.event}")
    for line in ev.data.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        out.append(f"data: {line}")
    return "\n".join(out) + "\n\n"


HEARTBEAT = ": ping\n\n"


def parse_last_event_id(raw: Optional[str]) -> Optional[int]:
    """Header values come from the client: accept only non-negative ints; anything else means 'no resume point'."""
    if raw is None:
        return None
    raw = raw.strip()
    if not raw.isascii() or not raw.isdigit() or len(raw) > 15:
        return None
    return int(raw)


class TooManySubscribers(Exception):
    pass


class _Sub:
    __slots__ = ("queue", "dropped")

    def __init__(self, size: int) -> None:
        self.queue: asyncio.Queue[Event] = asyncio.Queue(maxsize=size)
        self.dropped = False


class EventBus:
    def __init__(self, history: int = 100, sub_queue: int = 100, max_subscribers: int = 1000) -> None:
        self._history: Deque[Event] = collections.deque(maxlen=history)
        self._next_id = 1
        self._subs: set[_Sub] = set()
        self._sub_queue = sub_queue
        self._max = max_subscribers

    @property
    def subscriber_count(self) -> int:
        return len(self._subs)

    @property
    def last_id(self) -> int:
        return self._next_id - 1

    def publish(self, data: str, event: Optional[str] = None) -> Event:
        if len(data.encode()) > MAX_DATA_BYTES:
            raise ValueError("payload too large")
        if event is not None and (not event or len(event) > MAX_EVENT_NAME or any(c in event for c in "\r\n")):
            raise ValueError("invalid event name")
        ev = Event(self._next_id, data, event)
        self._next_id += 1
        self._history.append(ev)
        for s in list(self._subs):
            try:
                s.queue.put_nowait(ev)
            except asyncio.QueueFull:                      # slow consumer: cut it loose instead of growing memory
                s.dropped = True
                self._subs.discard(s)
        return ev

    def _subscribe(self, last_id: Optional[int]) -> tuple[list[Event], Optional[str], _Sub]:
        """Atomically snapshot the replay AND register for live events (no await in between, so nothing is lost or doubled)."""
        if len(self._subs) >= self._max:
            raise TooManySubscribers
        replay: list[Event] = []
        gap_note: Optional[str] = None
        if last_id is not None:
            oldest = self._history[0].id if self._history else self._next_id
            if last_id + 1 < oldest and last_id < self.last_id:
                gap_note = f"missed events {last_id + 1}..{oldest - 1}; state may be stale"
            replay = [e for e in self._history if e.id > last_id]
        sub = _Sub(self._sub_queue)
        self._subs.add(sub)
        return replay, gap_note, sub

    async def stream(self, last_id: Optional[int] = None, heartbeat: float = 15.0) -> AsyncIterator[str]:
        """Yields SSE text chunks until the consumer stops iterating (disconnect) or is dropped as too slow."""
        replay, gap, sub = self._subscribe(last_id)
        try:
            yield "retry: 3000\n\n"                        # tell the browser how long to wait before reconnecting
            if gap:
                yield f"event: resync\ndata: {gap}\n\n"            # no id: must not move the client's Last-Event-ID
            for ev in replay:
                yield format_event(ev)
            while True:
                try:
                    ev = await asyncio.wait_for(sub.queue.get(), timeout=heartbeat)
                except asyncio.TimeoutError:
                    if sub.dropped:
                        return
                    yield HEARTBEAT
                    continue
                yield format_event(ev)
                if sub.dropped and sub.queue.empty():
                    return
        finally:
            self._subs.discard(sub)                        # runs on disconnect (GeneratorExit/cancel) too: no leaked subscribers
