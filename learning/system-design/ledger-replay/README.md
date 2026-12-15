# LedgerReplay: an event-sourced account ledger

No stored balance. Accounts are streams of immutable `Deposited` / `Withdrawn` events; the balance is a **fold** over them (`state' = apply(state, event)`).

```bash
pip install -r requirements.txt
pytest                      # 20 tests
python demo.py              # overdraft bug traced to one event; snapshot effect
uvicorn api:app             # POST /accounts/{id}/deposit|withdraw, GET .../balance, GET .../history
```

## Design
- **Append-only, enforced by the database.** SQLite triggers abort any `UPDATE`/`DELETE` on `events` (tested). Amounts are positive integer cents (CHECK constraint and validation).
- **Order = per-account sequence number, not timestamp.** The brief says timestamp order; wall clocks skew and collide, a sequence can't. `UNIQUE(account_id, seq)` makes a lost race fail loudly. Timestamps are kept as metadata for audit.
- **Overdraft check and insert share one `BEGIN IMMEDIATE` transaction**, so concurrent withdrawals can't both pass the check: 8 threads (each with its own connection) withdrawing 300 from 1,000 give exactly 3 successes and 5 refusals, final balance 100.
- **Idempotent commands**: `event_id` (the `Idempotency-Key` header over HTTP) is unique; a retry returns the original event instead of double-applying; reusing an id for a *different* command is rejected (409).
- **Snapshots** every 50 events (configurable) store `(account, seq, balance)`. Replay starts from the newest snapshot. They are a disposable cache: `verify_snapshots` re-folds from zero to check them, `rebuild_snapshots` recomputes them. A corrupted snapshot is detected in a test.
- **Temporal query**: `balance_at(account, seq)` answers "what was the balance after event N" using the same fold.

## Debugging demo (`python demo.py`)
A buggy writer bypasses the overdraft check with a 9,500 withdrawal against an 8,500 balance. `audit()` replays from zero and reports the event that first drove the running balance negative: `#4 Withdrawn 9500` is the first offender (running balance -1,000, then -500 after the next deposit), while `balance_at(3)` shows 8,500 just before it. A bare `balance` column would only show -500, with no way to tell which write caused it. Also: with 2,030 events a full replay folds 2,030 events vs 30 with the snapshot (same balance).

## Trade-offs and limits (be honest in interviews)
- More moving parts than a CRUD row, and replay cost grows without snapshots; this is overkill for most apps and earns its keep for audit-heavy domains like money.
- Each `balance()` is a read-time fold (immediate consistency, no separate read model). At scale you'd project events into a fast read store (CQRS) asynchronously and accept eventual consistency there.
- **Schema evolution is not implemented**: changing an event's meaning needs a version field and upcasters, or a rebuild of projections.
- No multi-account transfers (that needs a saga or a transaction spanning two streams), no authentication on the API, single SQLite file (one writer at a time).
