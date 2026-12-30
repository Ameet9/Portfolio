# SnowID — a Snowflake-style distributed id generator

```
 0 | 41 bits: ms since custom epoch | 10 bits: worker id | 12 bits: sequence      = 64 bits (sign bit unused, ids are non-negative)
```
`id = (ms_since_epoch << 22) | (worker << 12) | sequence`. Time-ordered (B-tree friendly, unlike random UUIDv4), unique across workers with **no coordination at generation time**.

## Capacity (from the layout, asserted in a test)
4,096 ids per ms per worker = **4,096,000 / s per worker**; 1,024 workers = ~4.19 billion / s system-wide; 41 bits of ms = **69.7 years** from the epoch (default epoch 2025-01-01, not 1970, so no bits are wasted on the past).

## The tricky parts
- **Same millisecond**: sequence increments; at 4096 it *waits* for the next millisecond (counted in `waits`), never wraps into a duplicate.
- **Clock moves backwards** (NTP step): a small step (≤ 5 ms by default) is slept out; a bigger one raises `ClockMovedBackwards` rather than risk duplicates; if the clock is still behind after waiting it raises. (Alternatives: Hybrid Logical Clocks, or refusing to start.)
- **Worker ids are the real coordination problem**: two live workers with the same id will collide. Options: a config value baked into each deploy; a ZooKeeper/etcd lease; in Kubernetes the **StatefulSet ordinal** (`worker_id_from_hostname("snowid-7") == 7`, implemented and tested). The worker id comes from the environment, never from a client.
- **JSON/JavaScript**: ids above 2^53 lose precision as JS numbers, so the API returns **strings**; a test shows `int(float(id)) != id`.
- Thread-safe: one lock per generator (4 threads sharing one generator produced 120,000 unique ids).

## Run
`pip install -r requirements.txt && pytest`. HTTP: `WORKER_ID=3 SNOWID_TOKEN=<16+ chars> uvicorn --factory app:app_from_env` → `POST /next-id`, `GET /decode/{id}` (bearer token required).

## Measured
Single thread, real clock, this machine: **~730,000 ids/s** in pure Python (so the 4.1M/ms-sequence ceiling was never reached; `waits=0`).

## Verification
- 21 tests pass: bit layout and round-trip decode, sequence reset/overflow with a frozen fake clock (4,106 ids in one "millisecond" are all unique and ordered), backward-clock handling (small step, big step, recovery, still-behind), validation, epoch exhaustion, 8 workers in the same millisecond, **6 real threads × 20,000 ids with the real clock** (all 120,000 unique, per-worker monotonic), HTTP string ids and decode, auth.
- Mutation checks, all caught: sequence not reset, no overflow wait, no lock, wrong worker shift, backward clock ignored, no worker validation, wrong decode mask, epoch not applied. (My first run of these mutations was meaningless — the baseline test was failing because the sample id was exactly representable as a double; I fixed the test and re-ran.)
- Not verified: behaviour across a real NTP step on a real machine; multi-process generation with real worker-id assignment; the Kubernetes ordinal path was tested as a parsing function only.
