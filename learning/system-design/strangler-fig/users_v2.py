"""New users service: same success-path contract as legacy, but real validation, real status codes, uniqueness."""
import re

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from shared_db import Db

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class UserIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(max_length=254)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        if not _EMAIL.match(v):
            raise ValueError("invalid email")
        return v.lower()


def create_users_v2(db: Db) -> FastAPI:
    app = FastAPI(title="users v2")

    @app.get("/users")
    def users():
        with db.lock:
            return [dict(r) for r in db.conn.execute("SELECT id, name, email FROM users ORDER BY id")]

    @app.get("/users/{uid}")
    def user(uid: int):
        with db.lock:
            r = db.conn.execute("SELECT id, name, email FROM users WHERE id = ?", (uid,)).fetchone()
        if r is None:
            raise HTTPException(404, "no such user")                    # a real 404, unlike legacy
        return dict(r)

    @app.post("/users", status_code=201)
    def add_user(body: UserIn):
        with db.lock, db.conn:
            # App-level uniqueness: the legacy table has no UNIQUE index and adding one could break legacy writers.
            if db.conn.execute("SELECT 1 FROM users WHERE lower(email) = ?", (body.email,)).fetchone():
                raise HTTPException(409, "email already registered")
            cur = db.conn.execute("INSERT INTO users (name, email) VALUES (?, ?)", (body.name, body.email))
        return {"id": cur.lastrowid, "name": body.name, "email": body.email}

    return app
