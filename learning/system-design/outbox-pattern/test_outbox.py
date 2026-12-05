import json
import sqlite3

import pytest

from outbox import (
    FAILED,
    PENDING,
    PUBLISHED,
    Broker,
    IdempotentConsumer,
    connect,
    create_order,
    publish_pending,
)


def count(conn, table):
    return conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]


def test_order_and_event_written_together():
    conn = connect()
    order_id = create_order(conn, "ada", 1500)
    assert count(conn, "orders") == 1
    event = conn.execute("SELECT * FROM outbox_events").fetchone()
    assert event["status"] == PENDING and event["event_type"] == "OrderCreated"
    assert json.loads(event["payload"])["order_id"] == order_id


def test_rollback_leaves_neither_row_when_event_insert_fails():
    conn = connect()
    conn.execute("DROP TABLE outbox_events")  # force the 2nd insert to fail
    with pytest.raises(sqlite3.OperationalError):
        create_order(conn, "ada", 1500)
    assert count(conn, "orders") == 0


@pytest.mark.parametrize("customer,amount", [("", 100), ("  ", 100), ("ada", 0), ("ada", -5)])
def test_invalid_input_rejected_and_nothing_written(customer, amount):
    conn = connect()
    with pytest.raises(ValueError):
        create_order(conn, customer, amount)
    assert count(conn, "orders") == 0 and count(conn, "outbox_events") == 0


def test_event_survives_crash_and_restart(tmp_path):
    path = str(tmp_path / "shop.db")
    conn = connect(path)
    create_order(conn, "ada", 1500)
    conn.close()  # "crash" before any publishing happened

    conn2 = connect(path)  # restart
    assert count(conn2, "orders") == 1
    broker = Broker()
    assert publish_pending(conn2, broker)["published"] == 1
    assert broker.messages[0]["type"] == "OrderCreated"


def test_publish_marks_published_and_is_not_repeated():
    conn = connect()
    create_order(conn, "ada", 1500)
    broker = Broker()
    publish_pending(conn, broker)
    publish_pending(conn, broker)  # second cycle must be a no-op
    assert len(broker.messages) == 1
    assert conn.execute("SELECT status FROM outbox_events").fetchone()[0] == PUBLISHED


def test_crash_between_publish_and_mark_causes_duplicate_that_consumer_dedups(tmp_path):
    path = str(tmp_path / "shop.db")
    conn = connect(path)
    create_order(conn, "ada", 1500)
    broker = Broker()

    # Simulate crash after broker.publish but before the status update.
    row = conn.execute("SELECT * FROM outbox_events").fetchone()
    broker.publish({"event_id": row["id"], "type": row["event_type"], "payload": json.loads(row["payload"])})
    # status still PENDING -> restarted poller publishes it again
    publish_pending(connect(path), broker)
    assert len(broker.messages) == 2  # at-least-once: duplicate delivered

    consumer = IdempotentConsumer()
    results = [consumer.handle(m) for m in broker.messages]
    assert results == [True, False]
    assert len(consumer.processed) == 1


def test_retries_then_needs_review_and_does_not_block_others():
    conn = connect()
    create_order(conn, "bad", 100)
    create_order(conn, "good", 200)
    broker = Broker(fail_on=lambda m: m["payload"]["customer"] == "bad")
    for _ in range(3):
        publish_pending(conn, broker, max_retries=3)
    statuses = sorted(r["status"] for r in conn.execute("SELECT * FROM outbox_events"))
    assert statuses == sorted([FAILED, PUBLISHED])
    failed = conn.execute("SELECT * FROM outbox_events WHERE status = ?", (FAILED,)).fetchone()
    assert failed["retry_count"] == 3 and "unavailable" in failed["last_error"]


def test_batch_size_limits_one_cycle():
    conn = connect()
    for i in range(5):
        create_order(conn, f"c{i}", 100)
    broker = Broker()
    assert publish_pending(conn, broker, batch_size=2)["published"] == 2
    assert publish_pending(conn, broker, batch_size=10)["published"] == 3


def test_events_published_in_creation_order():
    conn = connect()
    for name in ["a", "b", "c"]:
        create_order(conn, name, 100)
    broker = Broker()
    publish_pending(conn, broker)
    assert [m["payload"]["customer"] for m in broker.messages] == ["a", "b", "c"]
