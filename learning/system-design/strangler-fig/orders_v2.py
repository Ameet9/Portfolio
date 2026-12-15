"""New orders service (the second slice to strangle): validation, 404s, and a user-must-exist rule."""
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from shared_db import Db


class OrderIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: int = Field(ge=1)
    total_cents: int = Field(ge=0, le=100_000_000)


def create_orders_v2(db: Db) -> FastAPI:
    app = FastAPI(title="orders v2")
    cols = "id, user_id, total_cents, status"

    @app.get("/orders")
    def orders(status: Literal["PLACED", "SHIPPED", "CANCELLED"] | None = Query(None)):
        sql, args = f"SELECT {cols} FROM orders", ()
        if status:
            sql, args = sql + " WHERE status = ?", (status,)
        with db.lock:
            return [dict(r) for r in db.conn.execute(sql + " ORDER BY id", args)]

    @app.get("/orders/{oid}")
    def order(oid: int):
        with db.lock:
            r = db.conn.execute(f"SELECT {cols} FROM orders WHERE id = ?", (oid,)).fetchone()
        if r is None:
            raise HTTPException(404, "no such order")
        return dict(r)

    @app.post("/orders", status_code=201)
    def place(body: OrderIn):
        with db.lock, db.conn:
            if not db.conn.execute("SELECT 1 FROM users WHERE id = ?", (body.user_id,)).fetchone():
                raise HTTPException(422, "unknown user_id")
            cur = db.conn.execute("INSERT INTO orders (user_id, total_cents, status) VALUES (?, ?, 'PLACED')",
                                  (body.user_id, body.total_cents))
        return {"id": cur.lastrowid, "user_id": body.user_id, "total_cents": body.total_cents, "status": "PLACED"}

    return app
