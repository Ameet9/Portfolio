"""Dispatcher API. The subscriber URL comes from config, NOT from the request: letting callers
choose it would be an SSRF hole. Run: WEBHOOK_SECRET=... SUBSCRIBER_URL=http://... uvicorn app:app"""
from __future__ import annotations

import os
import re
import uuid

import httpx
from fastapi import BackgroundTasks, FastAPI, HTTPException

from dispatcher import Dispatcher

EVENT_ID_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,100}$")


def create_app(dispatcher: Dispatcher | None = None) -> FastAPI:
    app = FastAPI(title="Webhook Dispatcher")
    if dispatcher is None:
        secret = os.environ.get("WEBHOOK_SECRET")
        url = os.environ.get("SUBSCRIBER_URL")
        if not secret or not url:
            raise RuntimeError("set WEBHOOK_SECRET and SUBSCRIBER_URL")
        dispatcher = Dispatcher(httpx.AsyncClient(), url, secret.encode(), db=os.environ.get("DISPATCH_DB", "dispatch.db"))
    app.state.dispatcher = dispatcher
    app.state.results = {}

    async def run(event_id: str, payload: dict) -> None:
        app.state.results[event_id] = await dispatcher.deliver(event_id, payload)

    @app.post("/events", status_code=202)
    async def post_event(payload: dict, tasks: BackgroundTasks, event_id: str | None = None) -> dict:
        event_id = event_id or str(uuid.uuid4())
        if not EVENT_ID_RE.match(event_id):
            raise HTTPException(422, "invalid event_id")
        tasks.add_task(run, event_id, payload)
        return {"event_id": event_id, "status": "accepted"}

    @app.get("/events/{event_id}")
    def status(event_id: str) -> dict:
        res = app.state.results.get(event_id)
        return {"event_id": event_id, "result": res.__dict__ if res else "pending",
                "attempts": dispatcher.attempt_log(event_id)}

    @app.get("/dlq")
    def dlq() -> list[dict]:
        return dispatcher.dead_letters()

    @app.post("/dlq/{event_id}/replay")
    async def replay(event_id: str) -> dict:
        try:
            return (await dispatcher.replay(event_id)).__dict__
        except KeyError:
            raise HTTPException(404, "not in DLQ")

    return app


def __getattr__(name: str):  # lazy so `import app` in tests doesn't need env vars
    if name == "app":
        return create_app()
    raise AttributeError(name)
