"""ChatScale: WebSocket chat that works across SEVERAL server instances by fanning messages out through Redis Pub/Sub.

Why it is needed: a WebSocket is pinned to the instance that accepted it, so with two instances behind a load balancer two users in
the same room may be connected to different processes. Each instance therefore
  * delivers a message to ITS OWN local connections immediately,
  * PUBLISHes it to the room's channel (`chat:room:<room>`) tagged with its instance name,
  * runs one listener task that receives every other instance's messages and delivers them to its local connections
    (messages tagged with its own name are skipped: no echo, no double delivery).
Per-room channels: an instance subscribes to a room only while it has a local member in it.
Failure behaviour: if Redis is unreachable, local delivery keeps working and the sender gets a warning frame; on reconnect the
listener re-subscribes to the active rooms. Pub/Sub is fire-and-forget: messages published while an instance is disconnected are lost.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

log = logging.getLogger("chatscale")
NAME_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
ROOM_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
MAX_TEXT = 1000


class ChatError(Exception):
    pass


def validate_join(room: str, user: str) -> None:
    if not ROOM_RE.match(room or ""):
        raise ChatError("invalid room")
    if not NAME_RE.match(user or ""):
        raise ChatError("invalid user")


def parse_client_frame(raw: str) -> str:
    """Returns the message text or raises ChatError. Never trusts the client."""
    try:
        data = json.loads(raw)
    except (ValueError, TypeError):
        raise ChatError("frame must be JSON")
    if not isinstance(data, dict) or not isinstance(data.get("text"), str):
        raise ChatError('expected {"text": "..."}')
    text = data["text"].strip()
    if not text:
        raise ChatError("empty message")
    if len(text) > MAX_TEXT:
        raise ChatError(f"message longer than {MAX_TEXT} characters")
    return text


@dataclass(eq=False)                                          # identity semantics: connections live in sets
class Conn:
    ws: Any
    room: str
    user: str
    id: str = field(default_factory=lambda: uuid.uuid4().hex[:8])
    tokens: float = 0.0
    last: float = 0.0


class ChatHub:
    def __init__(self, name: str, redis_factory: Callable[[], Any], max_connections: int = 200, send_timeout: float = 2.0,
                 rate_per_sec: float = 20.0, burst: int = 20, clock: Callable[[], float] = time.monotonic, use_bus: bool = True, bus_timeout: float = 1.0) -> None:
        self.bus_timeout = bus_timeout                         # never let a dead bus stall a chat connection's handler
        self.use_bus = use_bus                                 # False = the plan's deliberately broken first version (local delivery only)
        self.name, self._factory, self.max_connections, self.send_timeout = name, redis_factory, max_connections, send_timeout
        self.rate, self.burst, self._clock = rate_per_sec, burst, clock
        self.rooms: dict[str, set[Conn]] = {}
        self._redis: Any = None
        self._ps: Any = None
        self._cmds: asyncio.Queue = asyncio.Queue()
        self._listener: Optional[asyncio.Task] = None
        self._stopping = False
        self._watched: Any = None
        self.stats = {"local_delivered": 0, "remote_delivered": 0, "published": 0, "publish_failed": 0, "dropped_slow": 0,
                      "rate_limited": 0, "bus_reconnects": 0, "bad_bus_messages": 0}

    # ------------------------------------------------------------------ lifecycle
    async def start(self) -> "ChatHub":
        self._stopping = False
        if not self.use_bus:
            return self
        self._redis = self._factory()
        self._ps = self._redis.pubsub(ignore_subscribe_messages=True)
        self._listener = asyncio.create_task(self._listen())
        return self

    async def stop(self) -> None:
        self._stopping = True
        if self._listener:
            self._listener.cancel()
            try:
                await self._listener
            except (asyncio.CancelledError, Exception):
                pass
        for conns in list(self.rooms.values()):
            for c in list(conns):
                try:
                    await c.ws.close()
                except Exception:                              # noqa: BLE001
                    pass
        for obj in (self._ps, self._redis):
            if obj is None:
                continue
            try:
                await obj.aclose()
            except Exception:                                  # noqa: BLE001
                pass

    # ------------------------------------------------------------------ membership
    @staticmethod
    def channel(room: str) -> str:
        return f"chat:room:{room}"

    async def join(self, ws: Any, room: str, user: str) -> Conn:
        validate_join(room, user)
        if sum(len(s) for s in self.rooms.values()) >= self.max_connections:
            raise ChatError("server full")
        conn = Conn(ws, room, user, tokens=float(self.burst), last=self._clock())
        first = room not in self.rooms
        self.rooms.setdefault(room, set()).add(conn)
        if first and self.use_bus:
            await self._command("sub", self.channel(room))      # returns once the subscription is active
        return conn

    async def leave(self, conn: Conn) -> None:
        members = self.rooms.get(conn.room)
        if members is None:
            return
        members.discard(conn)
        if not members:
            del self.rooms[conn.room]
            if self.use_bus:
                await self._command("unsub", self.channel(conn.room))

    async def _command(self, op: str, channel: str) -> None:
        fut: asyncio.Future = asyncio.get_running_loop().create_future()
        await self._cmds.put((op, channel, fut))
        try:
            await asyncio.wait_for(fut, 5)
        except Exception as exc:                               # noqa: BLE001 - bus down: local chat still works
            log.warning("%s: %s %s failed: %r", self.name, op, channel, exc)

    # ------------------------------------------------------------------ sending
    def _allow(self, conn: Conn) -> bool:
        now = self._clock()
        conn.tokens = min(float(self.burst), conn.tokens + (now - conn.last) * self.rate)
        conn.last = now
        if conn.tokens >= 1:
            conn.tokens -= 1
            return True
        return False

    async def handle_text(self, conn: Conn, raw: str) -> None:
        try:
            text = parse_client_frame(raw)
        except ChatError as exc:
            await self._send(conn, {"type": "error", "text": str(exc)})
            return
        if not self._allow(conn):
            self.stats["rate_limited"] += 1
            await self._send(conn, {"type": "error", "text": "rate limit exceeded"})
            return
        msg = {"type": "message", "id": uuid.uuid4().hex, "room": conn.room, "user": conn.user, "text": text, "origin": self.name}
        await self._deliver_local(conn.room, msg)
        if not self.use_bus:
            return
        try:
            await asyncio.wait_for(self._redis.publish(self.channel(conn.room), json.dumps(msg)), self.bus_timeout)
            self.stats["published"] += 1
        except Exception as exc:                               # noqa: BLE001
            self.stats["publish_failed"] += 1
            log.warning("%s: publish failed: %r", self.name, exc)
            await self._send(conn, {"type": "warn", "text": "delivered to this server only (bus unavailable)"})

    async def _send(self, conn: Conn, frame: dict) -> bool:
        try:
            await asyncio.wait_for(conn.ws.send_text(json.dumps(frame)), self.send_timeout)
            return True
        except Exception:                                      # noqa: BLE001 - slow or dead client: drop it, never block the room
            if frame.get("type") == "message":
                self.stats["dropped_slow"] += 1
            members = self.rooms.get(conn.room)
            if members and conn in members:
                asyncio.create_task(self.leave(conn))
            try:
                await conn.ws.close()
            except Exception:                                  # noqa: BLE001
                pass
            return False

    async def _deliver_local(self, room: str, msg: dict, remote: bool = False) -> int:
        conns = list(self.rooms.get(room, ()))
        results = await asyncio.gather(*(self._send(c, msg) for c in conns))
        n = sum(results)
        self.stats["remote_delivered" if remote else "local_delivered"] += n
        return n

    # ------------------------------------------------------------------ bus listener (one task per instance)
    async def _listen(self) -> None:
        backoff = 0.1
        while not self._stopping:
            try:
                while True:
                    while not self._cmds.empty():
                        op, ch, fut = self._cmds.get_nowait()
                        try:
                            await (self._ps.subscribe(ch) if op == "sub" else self._ps.unsubscribe(ch))
                            if not fut.done():
                                fut.set_result(None)
                        except Exception as exc:               # noqa: BLE001
                            if not fut.done():
                                fut.set_exception(exc)
                            raise
                    conn = getattr(self._ps, "connection", None)
                    if conn is not None and conn is not self._watched:
                        conn.register_connect_callback(self._on_bus_connect)   # fires on every RE-connect (redis-py reconnects silently)
                        self._watched = conn
                    if not self._ps.subscribed:
                        await asyncio.sleep(0.02)              # nothing subscribed yet
                        continue
                    m = await self._ps.get_message(ignore_subscribe_messages=True, timeout=0.1)
                    if m and m.get("type") == "message":
                        await self._on_bus_message(m["data"])
                    backoff = 0.1
            except asyncio.CancelledError:
                raise
            except Exception as exc:                           # noqa: BLE001 - connection lost: back off, re-subscribe to active rooms
                log.warning("%s: bus error %r; retrying", self.name, exc)
                await asyncio.sleep(backoff)
                backoff = min(2.0, backoff * 2)
                try:
                    self._ps = self._redis.pubsub(ignore_subscribe_messages=True)
                    chans = [self.channel(r) for r in self.rooms]
                    if chans:
                        await self._ps.subscribe(*chans)
                    self.stats["bus_reconnects"] += 1
                except Exception:                              # noqa: BLE001
                    continue

    def _on_bus_connect(self, _conn: Any) -> None:
        self.stats["bus_reconnects"] += 1

    async def _on_bus_message(self, raw: bytes | str) -> None:
        try:
            msg = json.loads(raw)
            room, origin = msg["room"], msg["origin"]
            if msg.get("type") != "message" or not ROOM_RE.match(room) or not isinstance(msg["text"], str) or not NAME_RE.match(msg["user"]):
                raise ValueError("shape")
        except (ValueError, KeyError, TypeError):
            self.stats["bad_bus_messages"] += 1                # the bus is a trust boundary too
            return
        if origin == self.name:
            return                                             # our own message, already delivered locally
        await self._deliver_local(room, {k: msg[k] for k in ("type", "id", "room", "user", "text", "origin") if k in msg}, remote=True)
