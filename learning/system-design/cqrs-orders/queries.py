"""Query side: holds ONLY the read-model Store. It has no reference to the write DB at all."""
from __future__ import annotations

import json

from db import Store


class QueryService:
    def __init__(self, read: Store) -> None:
        self._r = read

    def get(self, order_id: str) -> dict | None:
        with self._r.lock:
            row = self._r.conn.execute("SELECT * FROM order_summary WHERE order_id = ?", (order_id,)).fetchone()
        return self._row(row) if row else None

    def list(self, *, customer_id: str | None = None, status: str | None = None,
             limit: int = 20, offset: int = 0) -> list[dict]:
        clauses, args = [], []
        if customer_id:
            clauses.append("customer_id = ?"); args.append(customer_id)
        if status:
            clauses.append("status = ?"); args.append(status)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""   # clause text is fixed; values are bound
        with self._r.lock:
            rows = self._r.conn.execute(
                f"SELECT * FROM order_summary {where} ORDER BY created_at DESC, order_id LIMIT ? OFFSET ?",
                (*args, limit, offset)).fetchall()
        return [self._row(r) for r in rows]

    @staticmethod
    def _row(r) -> dict:
        d = dict(r)
        d["items"] = json.loads(d.pop("items_json"))
        return d
