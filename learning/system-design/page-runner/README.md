# PageRunner — cursor (keyset) pagination vs OFFSET, FastAPI + SQLite

`GET /items?limit=&cursor=` returns newest-first pages ordered by `(created_at DESC, id DESC)`. The cursor
encodes the last row's `(created_at, id)` and the next page is `WHERE (created_at, id) < (?, ?)`, which uses the
composite index directly, so deep pages cost the same as the first. `id` breaks timestamp ties, and the
service fetches `limit + 1` rows to know whether another page exists (no phantom empty last page).

Safety: every value reaches SQL as a bound parameter; the cursor is strictly validated (base64 → JSON array of
two ints, bools rejected) and a bad one returns 400; `limit` is clamped to 100.

## Verified
`python -m pytest -q` — 23 tests: full walks at 6 page sizes return every row exactly once in order (with heavy
timestamp ties), insert-during-pagination causes no duplicates with keyset (and *does* with OFFSET, tested as the
known flaw), cursor validation incl. an injection string, EXPLAIN QUERY PLAN shows the index and no temp sort, HTTP flow.
Mutation check: 17 mutants, 16 caught + 1 not applicable; the survivor (dropping `id DESC` from the first-page
ORDER BY) is equivalent here because the composite index already yields that order.
`python bench.py` on 500 000 rows: page at offset 499 000 → OFFSET 22 ms vs keyset 0.18 ms (offset 0: same).

## NOT verified
- SQLite only (row-value comparison needs SQLite ≥ 3.15); Postgres/MySQL behaviour and plans were not run.
- The cursor is not signed: clients can forge positions (harmless for a public list, not for per-user data).
- No "previous page" cursor, no arbitrary sort columns, no total count. Timings are single-run, not statistical.
