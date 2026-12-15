"""The legacy monolith: users, orders, products in one app, with the sloppy habits legacy systems have
(200 OK with an error body, almost no validation). New services must stay compatible on the success path."""
from fastapi import FastAPI, Request

from shared_db import Db


def create_legacy(db: Db) -> FastAPI:
    app = FastAPI(title="legacy monolith")
    rows = lambda cur: [dict(r) for r in cur.fetchall()]

    @app.get("/users")
    def users():
        with db.lock:
            return rows(db.conn.execute("SELECT id, name, email FROM users ORDER BY id"))

    @app.get("/users/{uid}")
    def user(uid: int):
        with db.lock:
            r = db.conn.execute("SELECT id, name, email FROM users WHERE id = ?", (uid,)).fetchone()
        return dict(r) if r else {"error": "no such user"}              # legacy quirk: 200 + error body

    @app.post("/users")
    async def add_user(req: Request):
        body = await req.json()                                         # legacy quirk: no validation at all
        with db.lock, db.conn:
            cur = db.conn.execute("INSERT INTO users (name, email) VALUES (?, ?)", (str(body.get("name")), str(body.get("email"))))
        return {"id": cur.lastrowid, "name": str(body.get("name")), "email": str(body.get("email"))}

    @app.get("/orders")
    def orders():
        with db.lock:
            return rows(db.conn.execute("SELECT id, user_id, total_cents, status FROM orders ORDER BY id"))

    @app.get("/orders/{oid}")
    def order(oid: int):
        with db.lock:
            r = db.conn.execute("SELECT id, user_id, total_cents, status FROM orders WHERE id = ?", (oid,)).fetchone()
        return dict(r) if r else {"error": "no such order"}

    @app.get("/products")
    def products():
        with db.lock:
            return rows(db.conn.execute("SELECT id, name, price_cents FROM products ORDER BY id"))

    return app
