# CQRS Order Service

Writes and reads use **different models in different databases**, joined by an asynchronous projection.

```
POST /orders ─► CommandHandler ─► write_db.sqlite ──(same transaction)──► outbox row
                (validate first)   orders, order_items                         │
                                                                               ▼  background Projector
GET /orders[/id] ─► QueryService ─► read_db.sqlite  ◄── upsert ─────── rebuild summary from write DB
                    (holds ONLY       order_summary (flat, pre-joined)
                     the read DB)
```

| Piece | File | Rule it enforces |
|---|---|---|
| Write model | `db.py` (`orders`, `order_items`, `outbox`) | normalized, CHECK constraints, money in integer cents |
| Commands | `commands.py` | pydantic validation rejects bad intent with 422 *before* any SQL; order + items + outbox row commit in one transaction |
| Projector | `projector.py` | drains the outbox, rebuilds the summary from current write state, upserts. Idempotent; a failure leaves the row queued and it is retried |
| Read model | `db.py` (`order_summary`) | one flat row per order, items as JSON, no JOIN at query time |
| Queries | `queries.py` | constructed with the read `Store` only: it cannot read the write DB |

`POST /orders` returns **202**, not 201: the order is accepted and durable, but visible to queries only after the projection runs. `CQRS_SYNC_DELAY` (default 2 s) simulates replication lag; `/ops/projection-lag` shows pending events (it deliberately lives under `/ops`, because it looks at the write side's outbox and is not part of the query model).

## Run
```bash
pip install -r requirements.txt
python -m pytest -q          # 21 tests
python demo.py               # write, read immediately (404), watch it converge after ~2 s
uvicorn --factory app:create_app    # CQRS_SYNC_DELAY=2 by default; files land in the cwd
```
Demo output (real run): `POST -> 202 in 15 ms`, `GET -> 404` at t=0.02 s through t=2.04 s, `GET -> 200` at t=2.54 s.

## What the tests show
- Bad commands (empty items, negative price, float price, extra fields, weird ids) never reach storage.
- A failed transaction leaves no partial order.
- Read model stays stale until the delay elapses (fake clock, exact boundaries at +1.9 s and +2.1 s).
- Projection failure ("write succeeded, sync failed") is retried and recovers; replaying it is harmless.
- Queries cannot see an order that exists only in the write DB, which is the separation itself.
- End-to-end over HTTP with the real background thread, using a **polling assertion** (`eventually`), not an immediate one.

## When to use CQRS, and when not to
**Use it** when reads and writes are asymmetric in volume or shape: 100:1 reads, read views that join many aggregates, different scaling or storage per side (replicas, search index, cache), or several tailored read models over one source of truth.
**Don't** for ordinary CRUD with similar read/write shapes: you pay for a projection, a second schema, eventual-consistency UX ("I just saved it, where is it?") and a new failure mode (read model drifting from the write model), and get nothing back.

## Honest limits of this build
- The "broker" is a polling thread over a SQLite outbox table. That is the real outbox pattern's first half; production would publish the outbox to Kafka/SQS/RabbitMQ and have the projector consume (at-least-once, hence the idempotent upsert).
- Projection rebuilds from *current* write state, so ordering between two events for one order cannot corrupt it. Event-sourced or delta projections need per-aggregate ordering/versioning.
- Single process, SQLite, one lock per connection. No auth, no rate limiting, no read-model rebuild/backfill command (a real system needs one: drop `order_summary`, re-emit every order).
- Read-your-writes is not provided. Mitigations to add if needed: return the order from the command response, or have the client poll `/orders/{id}` until a version/ETag matches.
