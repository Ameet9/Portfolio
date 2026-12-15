"""A small fluent, parameterized SQL query builder (the idea behind Django's QuerySet / SQLAlchemy select()).

Two rules make it safe:
  1. VALUES never go into the SQL text. They are returned separately and bound by the driver ("?").
  2. IDENTIFIERS (table, column names) cannot be bound, so they are validated against a strict
     pattern (and an optional allow-list) the moment they are supplied, before any SQL exists.

The builder is MUTABLE: every chain method changes and returns `self`. Use `.clone()` before
branching a base query, or two branches will share (and corrupt) each other's conditions.
Not thread-safe: one builder per request.
"""
from __future__ import annotations

import re
import sqlite3
from typing import Any, Iterable, Sequence

_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")
MAX_IN_ITEMS = 500                    # SQLite's default variable limit is 32766; keep far below it

# suffix -> (SQL template, value transform).  "{c}" is the validated column name.
_SIMPLE = {"exact": "=", "ne": "!=", "gt": ">", "gte": ">=", "lt": "<", "lte": "<="}
_LIKE = {"contains": ("%", "%"), "startswith": ("", "%"), "endswith": ("%", "")}
OPERATORS = tuple(_SIMPLE) + tuple(_LIKE) + ("in", "isnull")


def _ident(name: str, what: str, allowed: frozenset[str] | None = None) -> str:
    if not isinstance(name, str) or not _IDENT.match(name):
        raise ValueError(f"invalid {what} name: {name!r}")
    if allowed is not None and name not in allowed:
        raise ValueError(f"unknown {what}: {name!r} (allowed: {sorted(allowed)})")
    return name


def _escape_like(s: str) -> str:
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class QueryBuilder:
    def __init__(self, table: str, columns: Iterable[str] | None = None) -> None:
        self._allowed = frozenset(_ident(c, "column") for c in columns) if columns is not None else None
        self.table = _ident(table, "table")
        self._select: list[str] = []
        self._conditions: list[tuple[bool, str, str, Any]] = []     # (negate, column, op, value)
        self._order: list[tuple[str, bool]] = []                    # (column, descending)
        self._limit: int | None = None
        self._offset: int | None = None

    # ---------- chain methods: validate now, render later ----------
    def select(self, *columns: str) -> "QueryBuilder":
        self._select = [_ident(c, "column", self._allowed) for c in columns]
        return self

    def where(self, **kwargs: Any) -> "QueryBuilder":
        return self._add(False, kwargs)

    def exclude(self, **kwargs: Any) -> "QueryBuilder":
        return self._add(True, kwargs)

    def order_by(self, *fields: str) -> "QueryBuilder":
        order = []
        for f in fields:
            if not isinstance(f, str) or not f:
                raise ValueError(f"invalid order field: {f!r}")
            desc = f.startswith("-")
            order.append((_ident(f[1:] if desc else f, "column", self._allowed), desc))
        self._order = order
        return self

    def limit(self, n: int) -> "QueryBuilder":
        self._limit = self._nonneg(n, "limit")
        return self

    def offset(self, n: int) -> "QueryBuilder":
        self._offset = self._nonneg(n, "offset")
        return self

    def clone(self) -> "QueryBuilder":
        c = QueryBuilder.__new__(QueryBuilder)
        c.table, c._allowed = self.table, self._allowed
        c._select, c._conditions, c._order = list(self._select), list(self._conditions), list(self._order)
        c._limit, c._offset = self._limit, self._offset
        return c

    # ---------- rendering ----------
    def to_sql(self) -> tuple[str, list[Any]]:
        """Return (sql_with_placeholders, params). Never interpolates a value."""
        params: list[Any] = []
        cols = ", ".join(self._select) if self._select else "*"
        sql = f"SELECT {cols} FROM {self.table}"
        if self._conditions:
            parts = []
            for negate, col, op, val in self._conditions:
                frag = self._render(col, op, val, params)
                parts.append(f"NOT ({frag})" if negate else frag)
            sql += " WHERE " + " AND ".join(parts)
        if self._order:
            sql += " ORDER BY " + ", ".join(f"{c} {'DESC' if d else 'ASC'}" for c, d in self._order)
        if self._limit is not None:
            sql += " LIMIT ?"; params.append(self._limit)
        elif self._offset is not None:
            sql += " LIMIT -1"                      # SQLite requires LIMIT before OFFSET
        if self._offset is not None:
            sql += " OFFSET ?"; params.append(self._offset)
        return sql, params

    def count_sql(self) -> tuple[str, list[Any]]:
        q = self.clone(); q._select, q._order, q._limit, q._offset = [], [], None, None
        sql, params = q.to_sql()
        return sql.replace("SELECT *", "SELECT COUNT(*)", 1), params

    # ---------- execution ----------
    def execute(self, conn: sqlite3.Connection) -> list[dict[str, Any]]:
        sql, params = self.to_sql()
        cur = conn.execute(sql, params)
        names = [d[0] for d in cur.description]
        return [dict(zip(names, row)) for row in cur.fetchall()]

    def first(self, conn: sqlite3.Connection) -> dict[str, Any] | None:
        rows = self.clone().limit(1).execute(conn)
        return rows[0] if rows else None

    def count(self, conn: sqlite3.Connection) -> int:
        sql, params = self.count_sql()
        return conn.execute(sql, params).fetchone()[0]

    # ---------- internals ----------
    def _add(self, negate: bool, kwargs: dict[str, Any]) -> "QueryBuilder":
        parsed = []
        for key, value in kwargs.items():
            col, _, op = key.partition("__")
            op = op or "exact"
            _ident(col, "column", self._allowed)
            if op not in OPERATORS:
                raise ValueError(f"unknown operator {op!r} in {key!r}; use one of {OPERATORS}")
            self._check_value(op, value, key)
            parsed.append((negate, col, op, value))
        self._conditions.extend(parsed)             # all-or-nothing: a bad kwarg leaves the builder untouched
        return self

    @staticmethod
    def _check_value(op: str, value: Any, key: str) -> None:
        if op == "in":
            if isinstance(value, (str, bytes)) or not isinstance(value, Sequence | set | frozenset | tuple):
                raise ValueError(f"{key} needs a list/tuple/set")
            if len(value) > MAX_IN_ITEMS:
                raise ValueError(f"{key}: at most {MAX_IN_ITEMS} items")
        elif op == "isnull":
            if not isinstance(value, bool):
                raise ValueError(f"{key} needs True or False")
        elif op in _LIKE and not isinstance(value, str):
            raise ValueError(f"{key} needs a string")
        elif op in ("gt", "gte", "lt", "lte") and value is None:
            raise ValueError(f"{key}: cannot compare with None (use __isnull)")

    @staticmethod
    def _render(col: str, op: str, val: Any, params: list[Any]) -> str:
        if op in _SIMPLE:
            if val is None:                          # SQL: "= NULL" is never true; the user means IS NULL
                if op == "exact": return f"{col} IS NULL"
                if op == "ne": return f"{col} IS NOT NULL"
            params.append(val)
            return f"{col} {_SIMPLE[op]} ?"
        if op in _LIKE:
            pre, post = _LIKE[op]
            params.append(f"{pre}{_escape_like(val)}{post}")
            return f"{col} LIKE ? ESCAPE '\\'"
        if op == "in":
            items = list(val)
            if not items:
                return "0 = 1"                       # empty IN () is a syntax error; "matches nothing" is the meaning
            params.extend(items)
            return f"{col} IN ({', '.join('?' * len(items))})"
        return f"{col} IS NULL" if val else f"{col} IS NOT NULL"

    @staticmethod
    def _nonneg(n: Any, what: str) -> int:
        if isinstance(n, bool) or not isinstance(n, int) or n < 0:
            raise ValueError(f"{what} must be a non-negative integer, got {n!r}")
        return n
