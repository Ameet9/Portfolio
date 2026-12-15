import time

import pytest
from fastapi.testclient import TestClient

from app import create_app
from commands import AlreadyCancelled, CommandHandler, CreateOrder, OrderNotFound
from db import READ_SCHEMA, WRITE_SCHEMA, Store, connect
from projector import Projector
from queries import QueryService

ITEMS = [{"sku": "A-1", "quantity": 2, "unit_price_cents": 1250}, {"sku": "B-2", "quantity": 1, "unit_price_cents": 999}]
BODY = {"customer_id": "cust-1", "items": ITEMS}


def eventually(fn, timeout=3.0, step=0.02):
    """Polling assertion: the right way to test an eventually-consistent system."""
    end = time.time() + timeout
    while True:
        try:
            return fn()
        except AssertionError:
            if time.time() > end:
                raise
            time.sleep(step)


@pytest.fixture
def parts(tmp_path):
    w = Store(connect(str(tmp_path / "w.sqlite"), WRITE_SCHEMA))
    r = Store(connect(str(tmp_path / "r.sqlite"), READ_SCHEMA))
    clock = {"t": 1_000.0}
    now = lambda: clock["t"]
    cmd = CommandHandler(w, sync_delay=2.0, clock=now)
    proj = Projector(w, r, clock=now)
    return w, r, cmd, proj, QueryService(r), clock


# ---------- command side ----------
@pytest.mark.parametrize("bad", [
    {"customer_id": "", "items": ITEMS},
    {"customer_id": "bad id!", "items": ITEMS},
    {"customer_id": "c", "items": []},
    {"customer_id": "c", "items": [{"sku": "A", "quantity": 0, "unit_price_cents": 1}]},
    {"customer_id": "c", "items": [{"sku": "A", "quantity": 1, "unit_price_cents": -5}]},
    {"customer_id": "c", "items": [{"sku": "A", "quantity": 1, "unit_price_cents": 1.5}]},
    {"customer_id": "c", "items": [{"sku": "A b", "quantity": 1, "unit_price_cents": 1}]},
    {"customer_id": "c", "items": ITEMS, "extra": 1},
])
def test_invalid_commands_rejected_before_touching_storage(tmp_path, bad):
    with TestClient(create_app(str(tmp_path / "w"), str(tmp_path / "r"), sync_delay=0)) as c:
        assert c.post("/orders", json=bad).status_code == 422
        assert c.app.state.projector.pending() == 0


def test_write_model_is_normalized_and_enqueues_in_same_transaction(parts):
    w, _, cmd, _, _, _ = parts
    oid = cmd.create_order(CreateOrder(**BODY))
    assert w.conn.execute("SELECT COUNT(*) FROM orders").fetchone()[0] == 1
    assert w.conn.execute("SELECT COUNT(*) FROM order_items WHERE order_id=?", (oid,)).fetchone()[0] == 2
    assert w.conn.execute("SELECT COUNT(*) FROM outbox WHERE order_id=?", (oid,)).fetchone()[0] == 1


def test_failed_write_leaves_no_partial_state(parts):
    w, _, cmd, _, _, _ = parts
    w.conn.execute("DROP TABLE outbox")        # make the last statement of the transaction blow up
    with pytest.raises(Exception):
        cmd.create_order(CreateOrder(**BODY))
    assert w.conn.execute("SELECT COUNT(*) FROM orders").fetchone()[0] == 0
    assert w.conn.execute("SELECT COUNT(*) FROM order_items").fetchone()[0] == 0


def test_cancel_unknown_and_twice(parts):
    _, _, cmd, _, _, _ = parts
    with pytest.raises(OrderNotFound):
        cmd.cancel_order("nope")
    oid = cmd.create_order(CreateOrder(**BODY))
    cmd.cancel_order(oid)
    with pytest.raises(AlreadyCancelled):
        cmd.cancel_order(oid)


# ---------- projection / read model ----------
def test_read_model_is_stale_until_delay_elapses(parts):
    _, _, cmd, proj, q, clock = parts
    oid = cmd.create_order(CreateOrder(**BODY))
    assert proj.drain() == 0 and q.get(oid) is None          # t+0: written, not visible
    clock["t"] += 1.9
    assert proj.drain() == 0 and q.get(oid) is None          # t+1.9: still stale
    clock["t"] += 0.2
    assert proj.drain() == 1                                 # t+2.1: converged
    assert q.get(oid) is not None


def test_read_model_is_denormalized_and_correct(parts):
    _, r, cmd, proj, q, clock = parts
    oid = cmd.create_order(CreateOrder(**BODY))
    clock["t"] += 5; proj.drain()
    got = q.get(oid)
    assert got["total_cents"] == 2 * 1250 + 999 and got["item_count"] == 3
    assert [i["sku"] for i in got["items"]] == ["A-1", "B-2"]
    assert r.conn.execute("SELECT COUNT(*) FROM order_summary").fetchone()[0] == 1   # one flat row


def test_cancel_propagates_by_upsert(parts):
    _, r, cmd, proj, q, clock = parts
    oid = cmd.create_order(CreateOrder(**BODY))
    clock["t"] += 5; proj.drain()
    cmd.cancel_order(oid)
    assert q.get(oid)["status"] == "PLACED"                  # stale again until the next sync
    clock["t"] += 5; proj.drain()
    assert q.get(oid)["status"] == "CANCELLED"
    assert r.conn.execute("SELECT COUNT(*) FROM order_summary").fetchone()[0] == 1


def test_projection_failure_is_retried_not_lost(parts):
    """The scenario from the interview question: write succeeded, read-model sync failed."""
    _, _, cmd, proj, q, clock = parts
    oid = cmd.create_order(CreateOrder(**BODY))
    clock["t"] += 5
    proj.on_before_apply = lambda _id: (_ for _ in ()).throw(RuntimeError("read db down"))
    assert proj.drain() == 0 and proj.pending() == 1 and q.get(oid) is None
    proj.on_before_apply = None
    assert proj.drain() == 1 and proj.pending() == 0 and q.get(oid) is not None


def test_projection_is_idempotent(parts):
    _, r, cmd, proj, q, clock = parts
    oid = cmd.create_order(CreateOrder(**BODY))
    clock["t"] += 5
    proj._project(oid); proj._project(oid); proj.drain()      # replayed three times
    assert r.conn.execute("SELECT COUNT(*) FROM order_summary").fetchone()[0] == 1
    assert q.get(oid)["total_cents"] == 3499


def test_queries_never_read_the_write_db(parts):
    """With a stale read model the write DB already has the order, yet queries cannot see it:
    the query service only holds the read Store."""
    w, _, cmd, _, q, _ = parts
    oid = cmd.create_order(CreateOrder(**BODY))
    assert w.conn.execute("SELECT 1 FROM orders WHERE id=?", (oid,)).fetchone()
    assert q.get(oid) is None and q.list() == []
    assert not any(isinstance(v, Store) and v is w for v in vars(q).values())


def test_list_filters_and_paging(parts):
    _, _, cmd, proj, q, clock = parts
    ids = []
    for i in range(5):
        clock["t"] += 1
        ids.append(cmd.create_order(CreateOrder(customer_id="a" if i % 2 == 0 else "b", items=[ITEMS[0]])))
    cmd.cancel_order(ids[0])
    clock["t"] += 10; proj.drain()
    assert len(q.list(customer_id="a")) == 3 and len(q.list(customer_id="b")) == 2
    assert len(q.list(status="CANCELLED")) == 1
    assert [o["order_id"] for o in q.list(limit=2)] == [ids[4], ids[3]]       # newest first
    assert [o["order_id"] for o in q.list(limit=2, offset=2)] == [ids[2], ids[1]]


def test_sql_injection_attempt_is_just_a_value(parts):
    _, _, cmd, proj, q, clock = parts
    cmd.create_order(CreateOrder(**BODY)); clock["t"] += 5; proj.drain()
    assert q.list(customer_id="x' OR '1'='1") == []
    assert len(q.list()) == 1


# ---------- end-to-end over HTTP with the real background projector ----------
def test_http_eventual_consistency_end_to_end(tmp_path):
    with TestClient(create_app(str(tmp_path / "w"), str(tmp_path / "r"), sync_delay=0.4, poll_interval=0.02)) as c:
        res = c.post("/orders", json=BODY)
        assert res.status_code == 202
        oid = res.json()["order_id"]
        assert c.get(f"/orders/{oid}").status_code == 404           # stale read, right after the write
        assert c.get("/ops/projection-lag").json()["pending_events"] == 1
        eventually(lambda: _ok(c.get(f"/orders/{oid}")))
        assert c.get(f"/orders/{oid}").json()["total_cents"] == 3499
        assert c.get("/ops/projection-lag").json()["pending_events"] == 0


def _ok(resp):
    assert resp.status_code == 200
    return resp


def test_http_cancel_errors_and_query_validation(tmp_path):
    with TestClient(create_app(str(tmp_path / "w"), str(tmp_path / "r"), sync_delay=0, poll_interval=0.02)) as c:
        assert c.post("/orders/nope/cancel").status_code == 404
        oid = c.post("/orders", json=BODY).json()["order_id"]
        assert c.post(f"/orders/{oid}/cancel").status_code == 202
        assert c.post(f"/orders/{oid}/cancel").status_code == 409
        eventually(lambda: _ok(c.get(f"/orders/{oid}")))
        eventually(lambda: _status(c, oid, "CANCELLED"))
        assert c.get("/orders", params={"limit": 0}).status_code == 422
        assert c.get("/orders", params={"limit": 101}).status_code == 422
        assert c.get("/orders", params={"status": "BOGUS"}).status_code == 422


def _status(c, oid, want):
    assert c.get(f"/orders/{oid}").json()["status"] == want
