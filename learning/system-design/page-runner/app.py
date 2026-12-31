import sqlite3

from fastapi import FastAPI, HTTPException, Query

import pagerunner as pr


def create_app(db: sqlite3.Connection) -> FastAPI:
    app = FastAPI()

    @app.get("/items")
    def items(limit: int | None = Query(None), cursor: str | None = None):
        try:
            return pr.page_by_cursor(db, limit, cursor)
        except pr.BadCursor:
            raise HTTPException(400, "invalid cursor")
        except ValueError as e:
            raise HTTPException(400, str(e))

    return app
