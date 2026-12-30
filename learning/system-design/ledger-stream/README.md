# LedgerStream — event sourcing with optimistic concurrency and snapshots

The balance is never stored: it is **derived** by replaying an append-only event log (SQLite). Snapshots every 10 events keep reads cheap.
(A related earlier project is [ledger-replay](../ledger-replay/README.md); this one adds DB-enforced immutability, a database-level concurrency guarantee, snapshot rebuilds and temporal queries.)

## Design
| Concern | How |
|---|---|
| Immutability | `BEFORE UPDATE`/`BEFORE DELETE` triggers `ABORT` — the **database** refuses edits, not just my code |
| Lost update (two clients both saw balance 1000, both withdraw 800) | caller passes `expected_version`; mismatch → **409**. `UNIQUE(account_id, version)` is the backstop even if the app check had a bug |
| Overdraft | withdraw is refused (422) when replayed balance < amount |
| Slow replay | snapshot `(account_id, version, balance)` every 10 events; replay starts from the latest one |
| Bad snapshot / replay bug | snapshots are derived: `rebuild_snapshots()` deletes and regenerates them from events |
| Time travel | `GET /accounts/{id}/balance-as-of?timestamp=` replays events `<= timestamp` (inclusive) |
| Auth / input | bearer token (≥16 chars, constant-time compare); amounts are positive integers in minor units, capped; parameterised SQL only |

## API
`POST /accounts/{id}/deposit|withdraw {amount, expected_version}` · `GET /accounts/{id}/balance` · `/history` · `/balance-as-of?timestamp=`
Run: `LEDGER_TOKEN=<16+ chars> uvicorn --factory app:app_from_env`. Tests: `pip install -r requirements.txt && pytest`.

## Measured
After 32 events the balance endpoint replayed **2** events (not 32): snapshots at 10, 20 and 30 (asserted in `test_api_flow_409_422_and_snapshot_effect`). In the ledger-level test, 25 events → 5 replayed with a snapshot, 25 without.

## Verification
- 20 tests pass, including 20 racing threads for the same version (exactly one winner) and a SQL-injection-shaped account id.
- Mutation checks, all caught: no version check, no overdraft check, exclusive as-of bound, wrong snapshot interval, snapshots ignored, withdraw treated as deposit, immutability trigger disabled.
- **Not verified:** multi-process writers on one SQLite file under load (threads share one connection guarded by a lock plus `BEGIN IMMEDIATE`); the as-of query ignores snapshots, so it is O(events up to the time) — a time-indexed snapshot would fix that; no event schema versioning/upcasting; no idempotency key on commands (a retried request after a lost response will 409, which is safe but needs client handling).
