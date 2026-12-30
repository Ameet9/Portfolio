import sqlite3
import threading

import pytest
from fastapi.testclient import TestClient

from app import create_app
from ledgerstream import ConcurrencyError, InsufficientFunds, Ledger

TOKEN = "ledger-token-123456"
H = {"Authorization": f"Bearer {TOKEN}"}


def test_replay_derives_balance_from_events():
    l = Ledger()
    l.append("a", "Deposited", 2000, 0); l.append("a", "Withdrawn", 500, 1); l.append("a", "Deposited", 100, 2)
    assert l.balance("a") == (1600, 3)
    assert [e.version for e in l.history("a")] == [1, 2, 3]
    assert l.balance("nobody") == (0, 0)


def test_events_are_immutable_at_the_database_level():
    l = Ledger(); l.append("a", "Deposited", 5, 0)
    with pytest.raises(sqlite3.DatabaseError, match="immutable"):
        l.db.execute("UPDATE events SET amount = 999")
    with pytest.raises(sqlite3.DatabaseError, match="immutable"):
        l.db.execute("DELETE FROM events")
    assert l.balance("a") == (5, 1)


def test_optimistic_concurrency_rejects_stale_expected_version():
    l = Ledger(); l.append("a", "Deposited", 1000, 0)
    l.append("a", "Withdrawn", 800, 1)                       # first writer wins
    with pytest.raises(ConcurrencyError) as ei:
        l.append("a", "Withdrawn", 800, 1)                   # second saw version 1 too
    assert (ei.value.expected, ei.value.actual) == (1, 2)
    assert l.balance("a") == (200, 2)


def test_overdraft_is_refused_even_with_correct_version():
    l = Ledger(); l.append("a", "Deposited", 100, 0)
    with pytest.raises(InsufficientFunds):
        l.append("a", "Withdrawn", 101, 1)
    assert l.current_version("a") == 1                       # nothing was written


def test_racing_threads_exactly_one_winner_per_version():
    l = Ledger(); l.append("a", "Deposited", 1000, 0)
    results = []
    def attempt():
        try:
            l.append("a", "Withdrawn", 800, 1); results.append("ok")
        except (ConcurrencyError, InsufficientFunds):
            results.append("rejected")
    ts = [threading.Thread(target=attempt) for _ in range(20)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert results.count("ok") == 1 and l.balance("a") == (200, 2)


def test_db_unique_constraint_backstops_the_application_check():
    l = Ledger(); l.append("a", "Deposited", 5, 0)
    with pytest.raises(sqlite3.IntegrityError):
        l.db.execute("INSERT INTO events (account_id,event_type,amount,version,timestamp) VALUES ('a','Deposited',1,1,0)")


def test_snapshots_every_n_events_and_replay_starts_from_the_latest():
    l = Ledger(snapshot_every=10)
    for i in range(25):
        l.append("a", "Deposited", 10, i)
    assert [r[0] for r in l.db.execute("SELECT version FROM snapshots ORDER BY version")] == [10, 20]
    assert l.balance("a") == (250, 25) and l.events_read == 5             # only events 21..25 replayed
    assert l.balance("a", use_snapshot=False) == (250, 25) and l.events_read == 25


def test_snapshot_is_derived_data_and_can_be_rebuilt_identically():
    l = Ledger(snapshot_every=5)
    for i in range(23):
        l.append("a", "Deposited" if i % 3 else "Deposited", i + 1, i)
    before = l.db.execute("SELECT * FROM snapshots ORDER BY version").fetchall()
    l.db.execute("UPDATE snapshots SET balance = -1")                       # corrupt the derived data
    assert l.rebuild_snapshots() == len(before)
    assert l.db.execute("SELECT * FROM snapshots ORDER BY version").fetchall() == before
    assert l.balance("a")[0] == sum(range(1, 24))


def test_accounts_are_independent():
    l = Ledger(snapshot_every=2)
    l.append("a", "Deposited", 10, 0); l.append("b", "Deposited", 99, 0); l.append("a", "Deposited", 10, 1)
    assert l.balance("a") == (20, 2) and l.balance("b") == (99, 1)


def test_balance_as_of_replays_only_events_up_to_the_time():
    l = Ledger(snapshot_every=2)
    l.append("a", "Deposited", 100, 0, now=1000.0); l.append("a", "Withdrawn", 30, 1, now=2000.0); l.append("a", "Deposited", 5, 2, now=3000.0)
    assert l.balance_as_of("a", 999) == 0
    assert l.balance_as_of("a", 1500) == 100
    assert l.balance_as_of("a", 2000) == 70                                 # inclusive
    assert l.balance_as_of("a", 9999) == 75


@pytest.mark.parametrize("amount", [0, -5, 1.5, "10", True, 10**13])
def test_input_validation(amount):
    with pytest.raises(ValueError):
        Ledger().append("a", "Deposited", amount, 0)


def test_bad_type_and_account():
    l = Ledger()
    with pytest.raises(ValueError): l.append("a", "Refunded", 1, 0)
    with pytest.raises(ValueError): l.append("", "Deposited", 1, 0)
    with pytest.raises(ValueError): l.append("x" * 65, "Deposited", 1, 0)
    with pytest.raises(ValueError): Ledger(snapshot_every=0)


@pytest.fixture()
def client():
    return TestClient(create_app(Ledger(snapshot_every=10), TOKEN))


def test_api_flow_409_422_and_snapshot_effect(client):
    assert client.post("/accounts/a/deposit", json={"amount": 1000, "expected_version": 0}, headers=H).json() == {"version": 1}
    assert client.post("/accounts/a/withdraw", json={"amount": 800, "expected_version": 1}, headers=H).status_code == 201
    r = client.post("/accounts/a/withdraw", json={"amount": 800, "expected_version": 1}, headers=H)
    assert r.status_code == 409 and r.json()["detail"]["actual"] == 2
    assert client.post("/accounts/a/withdraw", json={"amount": 999, "expected_version": 2}, headers=H).status_code == 422
    for i in range(3, 3 + 30):
        client.post("/accounts/a/deposit", json={"amount": 1, "expected_version": i - 1}, headers=H)
    b = client.get("/accounts/a/balance", headers=H).json()
    assert b == {"balance": 230, "version": 32, "events_replayed": 2}      # history has 32 events, balance replayed only 2
    assert len(client.get("/accounts/a/history", headers=H).json()) == 32


def test_api_auth_and_validation(client):
    assert client.get("/accounts/a/balance").status_code == 401
    assert client.get("/accounts/a/balance", headers={"Authorization": "Bearer wrong-wrong-wrong-1"}).status_code == 401
    assert client.post("/accounts/a/deposit", json={"amount": -1, "expected_version": 0}, headers=H).status_code == 422
    assert client.post("/accounts/a/deposit", json={"amount": 5}, headers=H).status_code == 422
    assert client.get("/accounts/a/balance-as-of?timestamp=abc", headers=H).status_code == 422
    with pytest.raises(ValueError):
        create_app(Ledger(), "short")


def test_sql_injection_in_account_id_is_just_a_string(client):
    evil = "a'; DROP TABLE events; --"
    assert client.post("/accounts/" + evil.replace(" ", "%20").replace(";", "%3B") + "/deposit", json={"amount": 1, "expected_version": 0}, headers=H).status_code == 201
    assert client.get("/accounts/a/balance", headers=H).status_code == 200
