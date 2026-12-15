import sqlite3
import threading

import pytest
from fastapi.testclient import TestClient

from api import create_app
from ledger import InsufficientFunds, Ledger, apply


def test_balance_is_a_fold_of_events():
    led = Ledger()
    led.deposit("a", 1000); led.withdraw("a", 300); led.deposit("a", 50)
    assert led.balance("a") == 750
    h = led.history("a")
    assert [e.seq for e in h] == [1, 2, 3]
    bal = 0
    for e in h:
        bal = apply(bal, e)
    assert bal == 750


def test_accounts_are_independent_and_empty_account_is_zero():
    led = Ledger()
    led.deposit("a", 5)
    assert led.balance("b") == 0 and led.history("b") == []


def test_overdraft_rejected_and_leaves_no_event():
    led = Ledger()
    led.deposit("a", 100)
    with pytest.raises(InsufficientFunds):
        led.withdraw("a", 101)
    assert len(led.history("a")) == 1 and led.balance("a") == 100
    led.withdraw("a", 100)                       # exact balance is allowed
    assert led.balance("a") == 0


@pytest.mark.parametrize("amt", [0, -5, 1.5, "10", None, True])
def test_invalid_amounts_rejected(amt):
    with pytest.raises(ValueError):
        Ledger().deposit("a", amt)


def test_blank_account_rejected():
    with pytest.raises(ValueError):
        Ledger().deposit("  ", 5)


def test_events_are_append_only_enforced_by_the_database():
    led = Ledger()
    led.deposit("a", 100)
    with pytest.raises(sqlite3.DatabaseError, match="append-only"):
        led.db.execute("UPDATE events SET amount = 999999")
    with pytest.raises(sqlite3.DatabaseError, match="append-only"):
        led.db.execute("DELETE FROM events")
    assert led.balance("a") == 100


def test_idempotent_retry_returns_same_event_and_does_not_double_apply():
    led = Ledger()
    e1 = led.deposit("a", 100, event_id="req-1")
    e2 = led.deposit("a", 100, event_id="req-1")
    assert e1 == e2 and led.balance("a") == 100 and len(led.history("a")) == 1
    with pytest.raises(ValueError):
        led.deposit("a", 999, event_id="req-1")  # same id, different command


def test_snapshot_gives_same_balance_with_far_fewer_events_replayed():
    led = Ledger(snapshot_every=50)
    for i in range(130):
        led.deposit("a", 10) if i % 3 else led.deposit("a", 7)
    full = led.balance("a", use_snapshot=False)
    n_full = led.events_replayed
    fast = led.balance("a")
    assert fast == full and n_full == 130 and led.events_replayed == 30    # snapshot at #100
    assert led.verify_snapshots("a")


def test_balance_at_uses_snapshots_correctly():
    led = Ledger(snapshot_every=5)
    for i in range(1, 21):
        led.deposit("a", i)
    for seq in (1, 4, 5, 6, 10, 13, 20):
        assert led.balance_at("a", seq) == seq * (seq + 1) // 2


def test_corrupted_snapshot_is_detected_and_rebuildable():
    led = Ledger(snapshot_every=5)
    for _ in range(12):
        led.deposit("a", 10)
    led.db.execute("UPDATE snapshots SET balance = 1 WHERE seq = 10")        # snapshots are a mutable cache
    assert not led.verify_snapshots("a")
    led.rebuild_snapshots("a")
    assert led.verify_snapshots("a") and led.balance("a") == 120


def test_audit_pinpoints_the_event_that_broke_the_balance():
    led = Ledger()
    led.deposit("a", 1000); led.withdraw("a", 200)
    bad = led.append_unchecked("a", "Withdrawn", 5000)
    led.deposit("a", 100)
    offenders = led.audit("a")
    assert offenders[0][0] == bad and offenders[0][1] == -4200
    assert led.balance_at("a", 2) == 800


def test_concurrent_withdrawals_cannot_overdraw(tmp_path):
    path = str(tmp_path / "l.db")
    Ledger(path).deposit("a", 1000)
    results = []

    def worker():
        led = Ledger(path)                        # one connection per thread
        try:
            led.withdraw("a", 300); results.append("ok")
        except InsufficientFunds:
            results.append("refused")

    ts = [threading.Thread(target=worker) for _ in range(8)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert results.count("ok") == 3 and results.count("refused") == 5
    assert Ledger(path).balance("a") == 100


def test_data_survives_reopen(tmp_path):
    p = str(tmp_path / "l.db")
    Ledger(p).deposit("a", 42)
    assert Ledger(p).balance("a") == 42


# ---- HTTP ----
def client():
    return TestClient(create_app(Ledger()))


def test_api_flow_and_status_codes():
    c = client()
    assert c.post("/accounts/a/deposit", json={"amount_cents": 500}).status_code == 201
    assert c.post("/accounts/a/withdraw", json={"amount_cents": 200}).status_code == 201
    assert c.get("/accounts/a/balance").json()["balance_cents"] == 300
    assert [e["event_type"] for e in c.get("/accounts/a/history").json()] == ["Deposited", "Withdrawn"]
    assert c.post("/accounts/a/withdraw", json={"amount_cents": 301}).status_code == 422
    assert c.post("/accounts/a/deposit", json={"amount_cents": -1}).status_code == 422
    assert c.post("/accounts/a/deposit", json={"amount_cents": 1.5}).status_code == 422
    assert c.get("/accounts/bad id!/balance").status_code == 422


def test_api_idempotency_key_header():
    c = client()
    for _ in range(3):
        assert c.post("/accounts/a/deposit", json={"amount_cents": 100}, headers={"Idempotency-Key": "k1"}).status_code == 201
    assert c.get("/accounts/a/balance").json()["balance_cents"] == 100
    assert c.post("/accounts/a/deposit", json={"amount_cents": 7}, headers={"Idempotency-Key": "k1"}).status_code == 409
