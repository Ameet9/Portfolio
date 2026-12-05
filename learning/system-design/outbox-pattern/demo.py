"""Walk through the outbox pattern, including a simulated crash."""
import os
import tempfile

from outbox import Broker, IdempotentConsumer, connect, create_order, publish_pending


def show(conn, label):
    rows = conn.execute("SELECT event_type, status, retry_count FROM outbox_events").fetchall()
    orders = conn.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
    print(f"[{label}] orders={orders} events={[tuple(r) for r in rows]}")


def main():
    path = os.path.join(tempfile.mkdtemp(), "shop.db")
    conn = connect(path)
    create_order(conn, "ada", 4200)
    show(conn, "after create_order")
    conn.close()
    print("-- process crashes before publishing; restart --")

    conn = connect(path)
    show(conn, "after restart (event survived)")
    broker, consumer = Broker(), IdempotentConsumer()
    print("publish cycle 1:", publish_pending(conn, broker))
    for m in broker.messages:
        consumer.handle(m)
    show(conn, "after publish")

    print("-- simulate crash after publish, before marking PUBLISHED --")
    create_order(conn, "bob", 100)
    row = conn.execute("SELECT * FROM outbox_events WHERE status='PENDING'").fetchone()
    broker.publish({"event_id": row["id"], "type": row["event_type"], "payload": {"customer": "bob"}})
    print("publish cycle 2:", publish_pending(conn, broker))
    for m in broker.messages:
        consumer.handle(m)
    print(f"broker got {len(broker.messages)} messages; consumer processed {len(consumer.processed)} "
          f"(duplicates ignored: {len(broker.messages) - len(consumer.processed)})")


if __name__ == "__main__":
    main()
