# Transactional Outbox Pattern

An order service writes the order and an `OrderCreated` event in **one database transaction**; a separate poller publishes pending events to a (fake) broker and marks them `PUBLISHED`.

## Run

```bash
python demo.py            # create -> crash -> restart -> publish -> duplicate -> dedup
python -m pytest -q       # 12 tests
```

## The problem: dual write

`INSERT order` + `broker.publish()` cannot share a transaction. Crash between them and you get an order with no event (publish after commit) or an event for an order that never committed (publish before commit). The outbox moves the "tell someone" intent into the same DB so one atomic commit covers both.

## Design

| Piece | Behaviour |
|---|---|
| `create_order` | `with conn:` inserts order + outbox row; commit or full rollback |
| `publish_pending` | Reads `PENDING` oldest-first (batch limit), publishes, then marks `PUBLISHED` |
| Crash after publish, before mark | Event stays `PENDING`, is re-published: **at-least-once** |
| `IdempotentConsumer` | Dedups on `event_id`, giving effectively-once processing |
| Retries | `retry_count` + `last_error`; after `max_retries` -> `NEEDS_REVIEW` so a poison event cannot block the rest |
| Index | `(status, created_at)` keeps the poll query cheap as the table grows |

Demo output (abridged): the event survives the simulated restart; after the crash-between-publish-and-mark case the broker holds 3 messages but the consumer processes 2 (1 duplicate ignored).

## Scaling and alternatives

- Multiple pollers: Postgres `SELECT ... FOR UPDATE SKIP LOCKED` so each claims distinct rows (SQLite here has no row locks, so this demo assumes one poller; the `AND status = 'PENDING'` guard only keeps the mark idempotent).
- Purge or archive `PUBLISHED` rows periodically.
- CDC (e.g. Debezium) reads the transaction log instead of polling: lower latency, no polling load, more infrastructure.
- Ordering is only per single poller; with parallel pollers use a partition key per aggregate.

## Interview notes

- Dual-write problem -> outbox table + poller/CDC.
- Eventual consistency: order exists immediately, event appears after the next poll.
- Exactly-once over a network is not realistic; at-least-once + idempotent consumers is the standard.
