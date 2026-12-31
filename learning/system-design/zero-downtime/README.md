# ZeroDowntime — expand → migrate → contract, rehearsed against live traffic

Rename `users.name` → `users.full_name` with a **fleet of 3 app instances** sharing one SQLite DB, while worker threads keep writing a unique value and reading it back (through possibly different instances).

| step | what runs | why it is safe |
|---|---|---|
| 0 | v1: write/read `name` | baseline |
| 1 expand | `ALTER TABLE ADD COLUMN full_name` | additive; v1 ignores it |
| 2 | rolling deploy **v2**: write both, read `name` | mixed v1/v2 fleet is consistent for readers of `name` |
| 3 backfill | batched `UPDATE … WHERE full_name IS NULL … LIMIT n`, pause between batches | small transactions; idempotent; never overwrites a newer `full_name` |
| gate | `unmigrated_rows() == 0` or **abort** | never flip reads with un-copied rows |
| 4 | rolling deploy **v3**: write both, read `full_name` | still dual-writing = rollback possible |
| 5 | rolling deploy **v4**: only `full_name` | nothing references `name` any more |
| 6 contract | `ALTER TABLE DROP COLUMN name` | last, irreversible step |

The load generator checks **correctness, not just exceptions**: a read that returns a different value than was just written counts as a failure (the "skip a phase" bug produces silent wrong reads, no exception).

## Measured (`python demo.py`: 20 000 rows, 4 workers × one write+read pair per ~100 ms, 3 instances)
Every phase, including backfill (19 962 rows copied in batches of 1 000) and the column drop: **0 failures** (≈ 650 operations in total). `name` is nullable from the start; v4 inserts rows without it.

## Negative controls (the point of the tests)
The wrong orders really fail under the same traffic: skipping the dual-write phase (v1→v3 straight) gives **silent wrong reads**; deploying v2 code before `expand` gives `OperationalError: no such column`; dropping `name` while v3 instances still write it gives `OperationalError`.

## Verification
19 pytest tests (~15–25 s, they use real threads and sleeps; timing-based but passed on 5 consecutive runs): per-version SQL semantics, upsert, parameterised values (`'); DROP TABLE` round-trips), backfill (batching sizes, idempotent/resumable, no overwrite, NULL names skipped, empty table, validation, sleeps between batches, concurrent writer not starved), mixed-fleet observed during rolling deploy, full migration under traffic with zero failures and data preserved, the gate, three negative controls, and the HTTP face via `TestClient` (404/422 handling).
Mutation checks, 13 mutants: all detected. Two caveats: removing the `full_name IS NULL` guard from the backfill makes it loop forever, which my runner reports as a hang (detected, but not by the "never overwrites" test I wrote for it); and a first run showed "no pause between batches" surviving until I added the sleep-recording test.
**Not verified:** Postgres/MySQL behaviour (lock modes, `ALTER` cost, replication lag — SQLite's `DROP COLUMN` rewrites the table under a write lock, which is cheap here and not at a billion rows); the traffic generator calls the app code in-process (the HTTP layer is tested separately, not under migration load); no real deploy tooling (blue-green/canary), no rollback rehearsal beyond "v3 still dual-writes".
