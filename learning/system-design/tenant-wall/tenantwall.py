"""TenantWall: multi-tenant isolation enforced by the DATABASE (Postgres row level security), not by WHERE clauses.

Request flow:  Bearer token -> tenant id (server side, never from the client) -> one transaction:
    SET LOCAL ROLE tw_app            (optional; needed only when connecting as a superuser/owner)
    set_config('app.tenant_id', $1, true)   (transaction-local, parameterised)
    <business query with NO tenant filter>   -> RLS adds it
"""
from __future__ import annotations

import hmac
import os
import re
import uuid
from contextlib import contextmanager
from typing import Callable, Iterator

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

ROLE_RE = re.compile(r"^[a-z_][a-z0-9_]{0,62}$")
MIN_TOKEN_LEN = 16


class Settings:
    def __init__(self, dsn: str, tokens: dict[str, str], app_role: str | None = "tw_app"):
        if app_role is not None and not ROLE_RE.match(app_role):
            raise ValueError("invalid role name")           # role names cannot be bind parameters, so validate strictly
        for tok, tenant in tokens.items():
            if len(tok) < MIN_TOKEN_LEN:
                raise ValueError("tokens must be at least 16 characters")
            uuid.UUID(tenant)                               # raises if not a UUID
        self.dsn, self.tokens, self.app_role = dsn, dict(tokens), app_role

    @classmethod
    def from_env(cls) -> "Settings":
        pairs = [p.split(":", 1) for p in os.environ["TENANT_TOKENS"].split(",") if p]   # "token:tenant-uuid,..."
        return cls(os.environ["DATABASE_URL"], {t: u for t, u in pairs}, os.environ.get("APP_ROLE", "tw_app") or None)


def tenant_for_token(settings: Settings, authorization: str | None) -> uuid.UUID:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "missing bearer token")
    presented = authorization[7:]
    found = None
    for tok, tenant in settings.tokens.items():              # constant-time compare against every token
        if hmac.compare_digest(tok.encode(), presented.encode()):
            found = tenant
    if found is None:
        raise HTTPException(401, "invalid token")
    return uuid.UUID(found)


@contextmanager
def tenant_tx(conn: psycopg.Connection, tenant: uuid.UUID, app_role: str | None) -> Iterator[psycopg.Cursor]:
    """Everything inside runs as `tenant`. SET LOCAL / set_config(..., true) vanish at COMMIT/ROLLBACK, so a pooled
    connection can never carry one tenant's identity into the next request."""
    with conn.transaction():
        with conn.cursor() as cur:
            if app_role:
                cur.execute(f'SET LOCAL ROLE "{app_role}"')  # identifier validated by ROLE_RE in Settings
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant),))
            yield cur


class DocIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(default="", max_length=10000)


def create_app(settings: Settings, connect: Callable[[], psycopg.Connection] | None = None) -> FastAPI:
    app = FastAPI(title="TenantWall", docs_url=None, redoc_url=None)
    connect = connect or (lambda: psycopg.connect(settings.dsn))

    def tenant(authorization: str | None = Header(default=None)) -> uuid.UUID:
        return tenant_for_token(settings, authorization)

    @app.get("/documents")
    def list_docs(t: uuid.UUID = Depends(tenant)):
        with connect() as conn, tenant_tx(conn, t, settings.app_role) as cur:
            cur.execute("SELECT id, title FROM documents ORDER BY title")    # no tenant filter on purpose
            return [{"id": str(i), "title": ti} for i, ti in cur.fetchall()]

    @app.get("/documents/{doc_id}")
    def get_doc(doc_id: uuid.UUID, t: uuid.UUID = Depends(tenant)):
        with connect() as conn, tenant_tx(conn, t, settings.app_role) as cur:
            cur.execute("SELECT id, title, body FROM documents WHERE id = %s", (doc_id,))
            row = cur.fetchone()
        if row is None:
            raise HTTPException(404, "not found")         # same answer for 'absent' and 'someone else's': no existence oracle
        return {"id": str(row[0]), "title": row[1], "body": row[2]}

    @app.post("/documents", status_code=201)
    def create_doc(doc: DocIn, t: uuid.UUID = Depends(tenant)):
        with connect() as conn, tenant_tx(conn, t, settings.app_role) as cur:
            cur.execute("INSERT INTO documents (title, body) VALUES (%s, %s) RETURNING id", (doc.title, doc.body))
            return {"id": str(cur.fetchone()[0])}          # tenant_id filled from the session setting, never from JSON

    @app.delete("/documents/{doc_id}", status_code=204)
    def delete_doc(doc_id: uuid.UUID, t: uuid.UUID = Depends(tenant)):
        with connect() as conn, tenant_tx(conn, t, settings.app_role) as cur:
            cur.execute("DELETE FROM documents WHERE id = %s", (doc_id,))
            if cur.rowcount == 0:
                raise HTTPException(404, "not found")

    # ── The bug this project exists to show. Do not copy. Never mounted unless explicitly enabled by the caller. ──
    def mount_naive() -> None:
        @app.get("/naive/docs/{doc_id}")
        def naive_get(doc_id: uuid.UUID, t: uuid.UUID = Depends(tenant)):
            with connect() as conn, conn.transaction(), conn.cursor() as cur:       # authenticated, but forgot the filter
                cur.execute("SELECT id, tenant_id, title FROM documents_naive WHERE id = %s", (doc_id,))
                row = cur.fetchone()
            if row is None:
                raise HTTPException(404, "not found")
            return {"id": str(row[0]), "tenant_id": str(row[1]), "title": row[2]}

    app.state.mount_naive = mount_naive
    return app


def app_from_env() -> FastAPI:
    """uvicorn --factory tenantwall:app_from_env"""
    return create_app(Settings.from_env())
