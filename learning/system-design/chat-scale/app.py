"""One chat server instance. Run two:  CHAT_NAME=A CHAT_PORT=8301 python app.py   CHAT_NAME=B CHAT_PORT=8302 python app.py
Needs a Redis (REDIS_HOST/REDIS_PORT). Nginx/Docker Compose from the plan are not included (not testable here)."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Optional, Sequence

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from starlette.websockets import WebSocketState

from chat import ChatError, ChatHub


def create_app(hub: ChatHub, allowed_origins: Optional[Sequence[str]] = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        await hub.start()
        yield
        await hub.stop()

    app = FastAPI(title=f"chat-{hub.name}", lifespan=lifespan)

    @app.get("/health")
    async def health() -> dict:
        return {"instance": hub.name, "rooms": {r: len(c) for r, c in hub.rooms.items()}, **hub.stats}

    @app.websocket("/ws")
    async def ws_endpoint(ws: WebSocket, room: str = "lobby", user: str = "") -> None:
        origin = ws.headers.get("origin")
        if allowed_origins is not None and origin not in allowed_origins:     # cross-site WebSocket hijacking guard (browsers send Origin)
            await ws.close(code=1008)
            return
        await ws.accept()
        try:
            conn = await hub.join(ws, room, user)
        except ChatError as exc:
            await ws.close(code=1008, reason=str(exc))
            return
        await ws.send_json({"type": "hello", "instance": hub.name, "room": room, "user": user})
        try:
            while True:
                await hub.handle_text(conn, await ws.receive_text())
        except WebSocketDisconnect:
            pass
        finally:
            await hub.leave(conn)

    return app


if __name__ == "__main__":
    import redis.asyncio as aioredis, uvicorn
    host, port = os.environ.get("REDIS_HOST", "127.0.0.1"), int(os.environ.get("REDIS_PORT", "6379"))
    hub = ChatHub(os.environ.get("CHAT_NAME", "A"), lambda: aioredis.Redis(host=host, port=port))
    uvicorn.run(create_app(hub), host="127.0.0.1", port=int(os.environ.get("CHAT_PORT", "8301")))
