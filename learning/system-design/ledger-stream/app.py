"""FastAPI front for LedgerStream. Mutating endpoints require a bearer token (LEDGER_TOKEN, >=16 chars)."""
import hmac
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from ledgerstream import DEPOSITED, MAX_AMOUNT, WITHDRAWN, ConcurrencyError, InsufficientFunds, Ledger


class Command(BaseModel):
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    expected_version: int = Field(ge=0)


def create_app(ledger: Ledger, token: str) -> FastAPI:
    if len(token) < 16:
        raise ValueError("token must be at least 16 characters")
    app = FastAPI(title="LedgerStream", docs_url=None, redoc_url=None)

    def auth(authorization: str | None = Header(default=None)) -> None:
        if not authorization or not authorization.startswith("Bearer ") or not hmac.compare_digest(authorization[7:].encode(), token.encode()):
            raise HTTPException(401, "unauthorized")

    def acct(account_id: str) -> str:
        if not account_id or len(account_id) > 64:
            raise HTTPException(422, "bad account id")
        return account_id

    def do(account_id: str, kind: str, cmd: Command):
        try:
            e = ledger.append(acct(account_id), kind, cmd.amount, cmd.expected_version)
        except ConcurrencyError as ex:
            raise HTTPException(409, {"error": "version conflict", "expected": ex.expected, "actual": ex.actual})
        except InsufficientFunds:
            raise HTTPException(422, "insufficient funds")
        return {"version": e.version}

    @app.post("/accounts/{account_id}/deposit", status_code=201, dependencies=[Depends(auth)])
    def deposit(account_id: str, cmd: Command):
        return do(account_id, DEPOSITED, cmd)

    @app.post("/accounts/{account_id}/withdraw", status_code=201, dependencies=[Depends(auth)])
    def withdraw(account_id: str, cmd: Command):
        return do(account_id, WITHDRAWN, cmd)

    @app.get("/accounts/{account_id}/balance", dependencies=[Depends(auth)])
    def balance(account_id: str):
        bal, v = ledger.balance(acct(account_id))
        return {"balance": bal, "version": v, "events_replayed": ledger.events_read}

    @app.get("/accounts/{account_id}/history", dependencies=[Depends(auth)])
    def history(account_id: str):
        return [e.__dict__ for e in ledger.history(acct(account_id))]

    @app.get("/accounts/{account_id}/balance-as-of", dependencies=[Depends(auth)])
    def as_of(account_id: str, timestamp: float):
        return {"balance": ledger.balance_as_of(acct(account_id), timestamp), "as_of": timestamp}

    return app


def app_from_env() -> FastAPI:
    return create_app(Ledger(os.environ.get("LEDGER_DB", "ledger.db")), os.environ["LEDGER_TOKEN"])
