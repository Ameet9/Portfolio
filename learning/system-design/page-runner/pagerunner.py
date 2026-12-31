"""Keyset (cursor) pagination vs OFFSET pagination over SQLite.

Order is (created_at DESC, id DESC): `id` breaks ties so the sort key is unique, which is what makes a
cursor unambiguous. All SQL is parameterized; the cursor is opaque, signed-free base64 JSON that is strictly
validated (a tampered cursor can only produce a 400, never SQL, because it is only ever bound as parameters).
"""
from __future__ import annotations

import base64
import json
import sqlite3

MAX_LIMIT = 100
DEFAULT_LIMIT = 20


class BadCursor(ValueError):
    pass


def connect(path: str = ":memory:") -> sqlite3.Connection:
    db = sqlite3.connect(path, check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, title TEXT NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS idx_items_created_id ON items (created_at DESC, id DESC)")
    return db


def encode_cursor(created_at: int, item_id: int) -> str:
    return base64.urlsafe_b64encode(json.dumps([created_at, item_id]).encode()).decode().rstrip("=")


def decode_cursor(cursor: str) -> tuple[int, int]:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4))
        a, b = json.loads(raw)
    except (ValueError, TypeError, json.JSONDecodeError):
        raise BadCursor("malformed cursor") from None
    if not (isinstance(a, int) and isinstance(b, int)) or isinstance(a, bool) or isinstance(b, bool):
        raise BadCursor("malformed cursor")
    return a, b


def clamp_limit(limit: int | None) -> int:
    if limit is None:
        return DEFAULT_LIMIT
    if limit < 1:
        raise ValueError("limit must be >= 1")
    return min(limit, MAX_LIMIT)


def page_by_cursor(db: sqlite3.Connection, limit: int | None = None, cursor: str | None = None) -> dict:
    n = clamp_limit(limit)
    if cursor is None:
        rows = db.execute("SELECT id, created_at, title FROM items ORDER BY created_at DESC, id DESC LIMIT ?", (n + 1,)).fetchall()
    else:
        ts, last_id = decode_cursor(cursor)
        rows = db.execute(
            "SELECT id, created_at, title FROM items WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT ?",
            (ts, last_id, n + 1),
        ).fetchall()
    has_more = len(rows) > n  # fetched one extra row to know whether another page exists
    rows = rows[:n]
    nxt = encode_cursor(rows[-1]["created_at"], rows[-1]["id"]) if has_more else None
    return {"items": [dict(r) for r in rows], "next_cursor": nxt}


def page_by_offset(db: sqlite3.Connection, limit: int | None = None, offset: int = 0) -> dict:
    n = clamp_limit(limit)
    if offset < 0:
        raise ValueError("offset must be >= 0")
    rows = db.execute("SELECT id, created_at, title FROM items ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?", (n, offset)).fetchall()
    return {"items": [dict(r) for r in rows]}
