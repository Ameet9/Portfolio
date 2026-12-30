"""Needs Postgres: set CS_TEST_DSN (PGlite socket server or a real Postgres) or these tests are skipped."""
import os
import pathlib
import sqlite3

import psycopg
import pytest

from changestream import Consumer, apply_event, open_sink

DSN = os.environ.get("CS_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="set CS_TEST_DSN to a Postgres DSN")


@pytest.fixture()
def pg():
    conn = psycopg.connect(DSN, autocommit=True, prepare_threshold=None)   # PGlite is one shared backend: avoid cross-connection prepared-statement name clashes
    conn.execute("DROP TABLE IF EXISTS products, change_log CASCADE")
    conn.execute((pathlib.Path(__file__).parent / "schema.sql").read_text())
    yield conn
    conn.close()


@pytest.fixture()
def sink(tmp_path):
    db = open_sink(str(tmp_path / "sink.db"))
    yield db
    db.close()


def replica(sink):
    return {r[0]: (r[1], r[2]) for r in sink.execute("SELECT id, name, price_cents FROM products WHERE deleted = 0")}


def source(pg):
    return {r[0]: (r[1], r[2]) for r in pg.execute("SELECT id, name, price_cents FROM products").fetchall()}


def test_trigger_captures_insert_update_delete_with_row_images(pg):
    pg.execute("INSERT INTO products (name, price_cents) VALUES ('pen', 100)")
    pg.execute("UPDATE products SET price_cents = 150 WHERE name = 'pen'")
    pg.execute("DELETE FROM products WHERE name = 'pen'")
    rows = pg.execute("SELECT op, row_id, payload FROM change_log ORDER BY seq").fetchall()
    assert [r[0] for r in rows] == ["I", "U", "D"]
    assert rows[0][2]["price_cents"] == 100 and rows[1][2]["price_cents"] == 150 and rows[2][2]["name"] == "pen"
    assert len({r[1] for r in rows}) == 1


def test_a_rolled_back_transaction_leaves_no_log_entries(pg):
    with pytest.raises(RuntimeError):
        with pg.transaction():
            pg.execute("INSERT INTO products (name, price_cents) VALUES ('ghost', 1)")
            raise RuntimeError("abort")
    assert pg.execute("SELECT count(*) FROM change_log").fetchone() == (0,)


def test_a_multi_row_transaction_is_logged_in_order_with_one_txid(pg):
    with pg.transaction():
        pg.execute("INSERT INTO products (name, price_cents) VALUES ('a', 1), ('b', 2), ('c', 3)")
    rows = pg.execute("SELECT seq, txid FROM change_log ORDER BY seq").fetchall()
    assert len(rows) == 3 and len({r[1] for r in rows}) == 1 and [r[0] for r in rows] == sorted(r[0] for r in rows)


def test_consumer_replicates_everything_and_converges(pg, sink):
    for i in range(25):
        pg.execute("INSERT INTO products (name, price_cents) VALUES (%s, %s)", (f"p{i}", i))
    pg.execute("UPDATE products SET price_cents = price_cents + 1000 WHERE id % 2 = 0")
    pg.execute("DELETE FROM products WHERE id % 5 = 0")
    c = Consumer(pg, sink, batch=7)
    c.drain()
    assert replica(sink) == source(pg)
    assert c.offset() == pg.execute("SELECT max(seq) FROM change_log").fetchone()[0]
    assert c.poll_once() == 0


def test_resumes_from_its_durable_offset_after_restart(pg, sink):
    pg.execute("INSERT INTO products (name, price_cents) VALUES ('a', 1), ('b', 2)")
    Consumer(pg, sink).drain()
    pg.execute("INSERT INTO products (name, price_cents) VALUES ('c', 3)")
    c2 = Consumer(pg, sink)                                 # a 'new process' with only the sink to remember
    assert c2.poll_once() == 1
    assert replica(sink) == source(pg)


def test_crash_before_commit_loses_nothing_and_duplicates_nothing(pg, sink):
    for i in range(10):
        pg.execute("INSERT INTO products (name, price_cents) VALUES (%s, %s)", (f"p{i}", i))
    boom = Consumer(pg, sink, batch=4, before_commit=lambda: (_ for _ in ()).throw(RuntimeError("kill -9")))
    with pytest.raises(RuntimeError):
        boom.poll_once()
    assert replica(sink) == {} and boom.offset() == 0       # the whole batch AND its offset rolled back together
    Consumer(pg, sink, batch=4).drain()
    assert replica(sink) == source(pg)
    assert sink.execute("SELECT count(*) FROM products").fetchone()[0] == 10


def test_replaying_the_whole_log_is_idempotent(pg, sink):
    pg.execute("INSERT INTO products (name, price_cents) VALUES ('a', 1)")
    pg.execute("UPDATE products SET price_cents = 2")
    pg.execute("INSERT INTO products (name, price_cents) VALUES ('b', 5)")
    pg.execute("DELETE FROM products WHERE name = 'b'")
    Consumer(pg, sink).drain()
    snapshot = replica(sink)
    sink.execute("UPDATE offsets SET seq = 0")              # simulate offset loss: at-least-once redelivery of everything
    Consumer(pg, sink).drain()
    assert replica(sink) == snapshot == source(pg)


def test_out_of_order_old_event_cannot_overwrite_newer_state():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.executescript("CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price_cents INTEGER, deleted INTEGER NOT NULL DEFAULT 0, last_seq INTEGER NOT NULL)")
    apply_event(db, 9, "U", 1, {"name": "new", "price_cents": 9})
    apply_event(db, 3, "U", 1, {"name": "old", "price_cents": 3})
    assert db.execute("SELECT name, last_seq FROM products").fetchone() == ("new", 9)


def test_delete_leaves_a_tombstone_that_blocks_a_replayed_older_insert():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.executescript("CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price_cents INTEGER, deleted INTEGER NOT NULL DEFAULT 0, last_seq INTEGER NOT NULL)")
    apply_event(db, 5, "D", 1, {})
    apply_event(db, 2, "I", 1, {"name": "zombie", "price_cents": 1})
    assert db.execute("SELECT deleted FROM products").fetchone() == (1,)
    apply_event(db, 8, "I", 1, {"name": "reborn", "price_cents": 1})      # a genuinely newer insert may reuse the id
    assert db.execute("SELECT deleted, name FROM products").fetchone() == (0, "reborn")


def test_events_from_possibly_open_transactions_are_not_read_yet(pg, sink):
    """The commit-order hazard: a log row whose txid is not older than the oldest open transaction must be withheld."""
    pg.execute("INSERT INTO products (name, price_cents) VALUES ('safe', 1)")
    xmin = pg.execute("SELECT pg_snapshot_xmin(pg_current_snapshot())::text::bigint").fetchone()[0]
    pg.execute("INSERT INTO change_log (table_name, op, row_id, payload, txid) VALUES ('products','I',999,%s::jsonb,%s)",
               ('{"name":"in-flight","price_cents":1}', xmin + 10_000))
    c = Consumer(pg, sink)
    assert c.drain() == 1
    assert 999 not in replica(sink)
    pg.execute("UPDATE change_log SET txid = 1 WHERE row_id = 999")      # 'the writer committed': now it is safe
    assert c.drain() == 1 and 999 in replica(sink)


def test_batch_validation_and_empty_log(pg, sink):
    with pytest.raises(ValueError):
        Consumer(pg, sink, batch=0)
    assert Consumer(pg, sink).poll_once() == 0


def test_constraints_reject_bad_rows_before_they_reach_the_log(pg):
    with pytest.raises(psycopg.errors.CheckViolation):
        pg.execute("INSERT INTO products (name, price_cents) VALUES ('', 1)")
    with pytest.raises(psycopg.errors.CheckViolation):
        pg.execute("INSERT INTO products (name, price_cents) VALUES ('x', -1)")
    assert pg.execute("SELECT count(*) FROM change_log").fetchone() == (0,)
