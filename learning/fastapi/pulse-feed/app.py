"""FastAPI front for PulseFeed. GET /events (SSE), POST /publish (bearer token), GET / (demo page)."""
from __future__ import annotations

import hmac
import os
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel, Field

from pulsefeed import EventBus, TooManySubscribers, parse_last_event_id

PAGE = """<!doctype html><meta charset=utf-8><title>PulseFeed</title>
<h1>PulseFeed</h1><p id=status>connecting...</p><ul id=log></ul>
<script>
const es = new EventSource('/events');           // the browser sends Last-Event-ID automatically when it reconnects
const log = document.getElementById('log'), st = document.getElementById('status');
es.onopen = () => st.textContent = 'connected';
es.onerror = () => st.textContent = 'reconnecting...';
function add(label, text) { const li = document.createElement('li'); li.textContent = label + text; log.prepend(li); }   // inserted as text, never parsed as HTML
es.onmessage = (e) => add('#' + e.lastEventId + ' ', e.data);
es.addEventListener('resync', (e) => add('RESYNC ', e.data));
</script>"""


class Publish(BaseModel):
    data: str = Field(min_length=1, max_length=8000)
    event: Optional[str] = Field(default=None, min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_.:-]+$")


def create_app(token: Optional[str] = None, bus: Optional[EventBus] = None, heartbeat: float = 15.0) -> FastAPI:
    secret = token if token is not None else os.environ.get("PULSE_TOKEN", "")
    if not secret:
        raise RuntimeError("set PULSE_TOKEN (publishing requires a bearer token)")
    app = FastAPI(title="PulseFeed")
    app.state.bus = bus or EventBus()

    def require_token(authorization: Optional[str] = Header(default=None)) -> None:
        got = (authorization or "").removeprefix("Bearer ").encode()
        if not hmac.compare_digest(got, secret.encode()):
            raise HTTPException(401, "invalid token")

    @app.get("/", response_class=HTMLResponse)
    def index() -> str:
        return PAGE

    @app.get("/events")
    async def events(request: Request, last_event_id: Optional[str] = Header(default=None),
                     last: Optional[str] = Query(default=None, alias="lastEventId")):
        resume = parse_last_event_id(last_event_id if last_event_id is not None else last)
        try:
            gen = app.state.bus.stream(resume, heartbeat)
            first = await gen.__anext__()                  # subscribes now, so a full house returns 503 instead of a broken stream
        except TooManySubscribers:
            raise HTTPException(503, "too many subscribers")

        async def body():
            try:
                yield first
                async for chunk in gen:
                    yield chunk
            finally:
                await gen.aclose()

        return StreamingResponse(body(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"})

    @app.post("/publish", status_code=201, dependencies=[Depends(require_token)])
    def publish(p: Publish) -> dict:
        ev = app.state.bus.publish(p.data, p.event)
        return {"id": ev.id, "subscribers": app.state.bus.subscriber_count}

    @app.get("/healthz")
    def health() -> dict:
        return {"ok": True, "subscribers": app.state.bus.subscriber_count, "last_id": app.state.bus.last_id}

    return app


app = create_app() if os.environ.get("PULSE_TOKEN") else None   # `uvicorn app:app` needs PULSE_TOKEN set; tests use create_app(token=...)
