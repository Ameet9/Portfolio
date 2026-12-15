"""FastAPI wiring. Commands -> write DB. Queries -> read DB. A background projector links them."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, status

from commands import AlreadyCancelled, CommandHandler, CreateOrder, OrderNotFound
from db import READ_SCHEMA, WRITE_SCHEMA, Store, connect
from projector import Projector
from queries import QueryService


def create_app(write_path: str = "write_db.sqlite", read_path: str = "read_db.sqlite",
               sync_delay: float | None = None, poll_interval: float = 0.1) -> FastAPI:
    delay = float(os.environ.get("CQRS_SYNC_DELAY", "2.0")) if sync_delay is None else sync_delay
    write = Store(connect(write_path, WRITE_SCHEMA))
    read = Store(connect(read_path, READ_SCHEMA))
    commands = CommandHandler(write, sync_delay=delay)
    queries = QueryService(read)
    projector = Projector(write, read)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        projector.start(poll_interval)
        yield
        projector.stop()
        write.close(); read.close()

    app = FastAPI(title="CQRS orders", lifespan=lifespan)
    app.state.projector = projector

    # ---- command side ----
    @app.post("/orders", status_code=status.HTTP_202_ACCEPTED)
    def place_order(cmd: CreateOrder) -> dict:
        # 202, not 201: the order is accepted and saved, but the read model may not show it yet.
        return {"order_id": commands.create_order(cmd), "read_model": "eventually consistent"}

    @app.post("/orders/{order_id}/cancel", status_code=status.HTTP_202_ACCEPTED)
    def cancel_order(order_id: str) -> dict:
        try:
            commands.cancel_order(order_id)
        except OrderNotFound:
            raise HTTPException(404, "unknown order")
        except AlreadyCancelled:
            raise HTTPException(409, "order already cancelled")
        return {"order_id": order_id}

    # ---- query side (read DB only) ----
    @app.get("/orders/{order_id}")
    def get_order(order_id: str) -> dict:
        found = queries.get(order_id)
        if found is None:
            raise HTTPException(404, "not in the read model (unknown, or not projected yet)")
        return found

    @app.get("/orders")
    def list_orders(customer_id: str | None = Query(None, max_length=64),
                    status_: Literal["PLACED", "CANCELLED"] | None = Query(None, alias="status"),
                    limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)) -> list[dict]:
        return queries.list(customer_id=customer_id, status=status_, limit=limit, offset=offset)

    # ---- ops (explicitly NOT part of the query model: it looks at the write side's outbox) ----
    @app.get("/ops/projection-lag")
    def lag() -> dict:
        return {"pending_events": projector.pending()}

    return app
