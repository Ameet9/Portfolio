"""Thin HTTP layer. Run: uvicorn api:app   (LEDGER_DB env picks the SQLite file; default ledger.db)"""
from __future__ import annotations

import os
import re
from dataclasses import asdict

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from ledger import InsufficientFunds, Ledger

ACCOUNT_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class Amount(BaseModel):
    amount_cents: int = Field(gt=0, le=10**12)


def create_app(ledger: Ledger | None = None) -> FastAPI:
    app = FastAPI(title="LedgerReplay")
    led = ledger or Ledger(os.environ.get("LEDGER_DB", "ledger.db"))

    def acct(account_id: str) -> str:
        if not ACCOUNT_RE.match(account_id):
            raise HTTPException(422, "invalid account id")
        return account_id

    @app.post("/accounts/{account_id}/deposit", status_code=201)
    def deposit(account_id: str, body: Amount, idempotency_key: str | None = Header(default=None)) -> dict:
        try:
            return asdict(led.deposit(acct(account_id), body.amount_cents, idempotency_key))
        except ValueError as e:
            raise HTTPException(409, str(e))

    @app.post("/accounts/{account_id}/withdraw", status_code=201)
    def withdraw(account_id: str, body: Amount, idempotency_key: str | None = Header(default=None)) -> dict:
        try:
            return asdict(led.withdraw(acct(account_id), body.amount_cents, idempotency_key))
        except InsufficientFunds as e:
            raise HTTPException(422, str(e))
        except ValueError as e:
            raise HTTPException(409, str(e))

    @app.get("/accounts/{account_id}/balance")
    def balance(account_id: str) -> dict:
        return {"account_id": acct(account_id), "balance_cents": led.balance(account_id)}

    @app.get("/accounts/{account_id}/history")
    def history(account_id: str) -> list[dict]:
        return [asdict(e) for e in led.history(acct(account_id))]

    return app


def __getattr__(name: str):
    if name == "app":
        return create_app()
    raise AttributeError(name)
