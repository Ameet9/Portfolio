"""Command side: validates intent and writes the normalized model. Never touches the read DB."""
from __future__ import annotations

import re
import time
import uuid
from datetime import datetime, timezone

from pydantic import BaseModel, ConfigDict, Field, field_validator

from db import Store

_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
MAX_ITEMS = 100


class ItemIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sku: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    quantity: int = Field(ge=1, le=1_000)
    unit_price_cents: int = Field(ge=0, le=10_000_000)      # money as integer cents, never floats


class CreateOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str
    items: list[ItemIn] = Field(min_length=1, max_length=MAX_ITEMS)

    @field_validator("customer_id")
    @classmethod
    def _customer(cls, v: str) -> str:
        if not _ID.match(v):
            raise ValueError("customer_id must be 1-64 chars of letters, digits, '_' or '-'")
        return v


class OrderNotFound(Exception):
    pass


class AlreadyCancelled(Exception):
    pass


class CommandHandler:
    def __init__(self, write: Store, sync_delay: float = 2.0, clock=time.time) -> None:
        self._w = write
        self._delay = sync_delay
        self._clock = clock

    def create_order(self, cmd: CreateOrder) -> str:
        order_id = uuid.uuid4().hex
        now = self._clock()
        created = datetime.fromtimestamp(now, timezone.utc).isoformat(timespec="seconds")
        with self._w.lock, self._w.conn:                    # one transaction: order + items + outbox row
            self._w.conn.execute(
                "INSERT INTO orders (id, customer_id, status, created_at) VALUES (?, ?, 'PLACED', ?)",
                (order_id, cmd.customer_id, created))
            self._w.conn.executemany(
                "INSERT INTO order_items (order_id, sku, quantity, unit_price_cents) VALUES (?, ?, ?, ?)",
                [(order_id, i.sku, i.quantity, i.unit_price_cents) for i in cmd.items])
            self._enqueue(order_id, now)
        return order_id

    def cancel_order(self, order_id: str) -> None:
        with self._w.lock, self._w.conn:
            row = self._w.conn.execute("SELECT status FROM orders WHERE id = ?", (order_id,)).fetchone()
            if row is None:
                raise OrderNotFound(order_id)
            if row["status"] == "CANCELLED":
                raise AlreadyCancelled(order_id)
            self._w.conn.execute("UPDATE orders SET status = 'CANCELLED' WHERE id = ?", (order_id,))
            self._enqueue(order_id, self._clock())

    def _enqueue(self, order_id: str, now: float) -> None:
        self._w.conn.execute(
            "INSERT INTO outbox (order_id, available_at) VALUES (?, ?)", (order_id, now + self._delay))
