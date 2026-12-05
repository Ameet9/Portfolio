"""PoolGuard API. DB_MODE=fake (default) uses the in-process fake; DB_MODE=postgres uses psycopg2.

Endpoints are plain `def` so FastAPI runs each in a worker thread (blocking driver calls).
"""
from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException

from fake_pg import FakeServer, TooManyConnections
from pool import ConnectionPool, PoolTimeout

POOL_SIZE = int(os.getenv("POOL_SIZE", "10"))
POOL_TIMEOUT_S = float(os.getenv("POOL_TIMEOUT_S", "2.0"))
DB_MODE = os.getenv("DB_MODE", "fake")

if DB_MODE == "postgres":
    import psycopg2  # type: ignore[import-not-found]

    TooManyErrors: tuple[type[Exception], ...] = (psycopg2.OperationalError,)

    class _PgConn:
        def __init__(self) -> None:
            self._c = psycopg2.connect(
                host=os.getenv("PGHOST", "localhost"),
                port=int(os.getenv("PGPORT", "5433")),
                user=os.getenv("PGUSER", "postgres"),
                password=os.environ["PGPASSWORD"],  # never hard-coded
                dbname=os.getenv("PGDATABASE", "postgres"),
            )

        def query_one(self, sql: str = "SELECT pg_sleep(0.05), 1") -> int:
            with self._c.cursor() as cur:
                cur.execute(sql)
                return cur.fetchone()[1]

        def close(self) -> None:
            self._c.close()

    def new_connection() -> _PgConn:
        return _PgConn()

    server = None
else:
    server = FakeServer()
    TooManyErrors = (TooManyConnections,)
    new_connection = server.connect  # type: ignore[assignment]

app = FastAPI(title="PoolGuard")
pool = ConnectionPool(new_connection, size=POOL_SIZE, timeout=POOL_TIMEOUT_S)


@app.get("/naive")
def naive() -> dict[str, int]:
    """Version A: new connection per request."""
    try:
        conn = new_connection()
    except TooManyErrors as exc:
        raise HTTPException(status_code=503, detail=f"db refused connection: {exc}") from exc
    try:
        return {"result": conn.query_one()}
    finally:
        conn.close()


@app.get("/pooled")
def pooled() -> dict[str, int]:
    """Version B: borrow from a bounded pool; wait up to the timeout, then fail fast."""
    try:
        with pool.connection() as conn:
            return {"result": conn.query_one()}
    except PoolTimeout as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except TooManyErrors as exc:
        raise HTTPException(status_code=503, detail=f"db refused connection: {exc}") from exc


@app.get("/stats")
def stats() -> dict[str, int | None]:
    if server is None:
        return {"open": None, "peak": None, "total_connects": None}
    return {"open": server.open_connections, "peak": server.peak_open, "total_connects": server.total_connects}
