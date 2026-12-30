# ChangeStream — trigger-based change data capture (Postgres → SQLite replica)

`schema.sql`: a `products` table, an append-only `change_log` (seq, op I/U/D, row image as jsonb, writer txid) filled by an
`AFTER INSERT OR UPDATE OR DELETE` trigger **in the same transaction as the change** — rolled-back writes never appear.
`changestream.py`: a consumer that reads the log in order and applies it to a separate store.

## Guarantees and how each is achieved
| Concern | Mechanism |
|---|---|
| No lost events on crash | offset lives **in the sink**, written in the same SQLite transaction as the applied rows; a crash before COMMIT rolls back both |
| Duplicates (at-least-once redelivery) | upserts guarded by `WHERE excluded.last_seq > products.last_seq`, so replay is idempotent and an old event cannot overwrite newer state |
| Deleted then replayed old insert | deletes keep a **tombstone** with its seq |
| Commit-order gap (seq 5 commits after seq 6 is visible) | the reader only takes rows with `txid < pg_snapshot_xmin(pg_current_snapshot())`, i.e. older than every open transaction |
| Bad data | CHECK constraints reject it before the trigger fires |

## Triggers vs the alternatives
Triggers: simple, transactional, no extra infrastructure, but add write latency/amplification, are visible in the schema, and
must be kept in step with it. WAL-based CDC (logical decoding / Debezium) has no write-path cost and sees all tables, but needs
replication slots, WAL retention management and more moving parts. Polling a `updated_at` column misses deletes and ties.

## Run
```
pip install -r requirements.txt
CS_TEST_DSN="host=... user=... dbname=..." pytest     # tests are skipped without a DSN
python demo.py "<dsn>"                                 # crash-and-recover demo (real output below)
```
```
consumer crashed: process killed mid-batch
offset after crash (nothing was half-applied): 0
events applied after restart: 16
source rows: 11  replica rows: 11  identical: True
```

## Verification (honest)
- 12 tests pass on **PGlite 0.6.4 (Postgres 19 as WASM) via pglite-socket + psycopg**. **Not run on a real Postgres server** (no Docker/Postgres here).
- Mutation checks: removing the xmin guard (1 test fails), removing the seq guard on upserts (2 fail), `offset never advances` (the drain loops forever — detected only by a hang). A weak mutant that moved the offset write out of the transaction was **not** caught by my crash hook, which only fails right before the final COMMIT — so the "offset and rows are atomic" claim rests on the single-transaction code and the one crash test, not on exhaustive fault injection.
- **The commit-order protection is not tested with truly concurrent writers**: PGlite is a single backend. The test fabricates a log row with a txid newer than the oldest open transaction and checks that it is withheld, then released.
- Not included: schema evolution of payloads, multiple tables per consumer, log truncation/retention, consumer groups, backpressure.
