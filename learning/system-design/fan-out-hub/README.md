# FanOutHub — Backend-for-Frontend aggregator (fan-out / fan-in)

`GET /dashboard/{user_id}` calls three downstream services (users 100 ms, orders 300 ms, recommendations 100 ms — 3 s for "slow" users) **concurrently**, merges the answers, and degrades gracefully.

* `fanout.aggregate(deps, user_id, concurrent=True)`: `asyncio.gather` over `_one(dep)`; `_one` never raises, so one dependency can't sink the page. Sections are `{"data":…, "degraded":false}` or `{"data":null, "degraded":true, "reason":"timeout | error:<Type> | bulkhead"}`; the top level has `degraded` (any section) and `elapsed_ms`.
* **Per-call timeout** (`asyncio.wait_for` around each call, not around the whole gather) — and the timed-out call is really cancelled (tested), so it doesn't keep running in the background.
* **Bulkhead** (stretch from the interview question): `Dependency(max_concurrent=N, queue_wait=s)`; when a dependency's slots are full a request is shed (`reason: bulkhead`) immediately, or after waiting `queue_wait`. Slots are released on success, timeout and error (tested).
* `services.py`: mock services, `http_dependency` (httpx client + `raise_for_status`), `create_bff`. Ids are validated (`[A-Za-z0-9_-]{1,64}`) before being forwarded.
* `concurrent=False` is the sequential mode kept only for the before/after measurement.

## Measured (`python demo.py`, real processes on 127.0.0.1, 20 requests each, per-call timeout 1 s)
| mode | median | max | degraded responses |
|---|---|---|---|
| concurrent (`gather`) | **315 ms** | 1012 ms | 2 / 20 (the two "slow" users, recommendations timed out) |
| sequential | 533 ms | 1433 ms | 2 / 20 |

Concurrent ≈ slowest healthy call (300 ms) + overhead; sequential ≈ the sum (500 ms) + overhead; a timed-out dependency costs the full 1 s timeout either way (so the *max* is the timeout). Speed-up on the median ≈ 1.7×, a bit above the plan's guessed 1.5×. One machine, one run of 20 — no confidence intervals.

## Verification
18 pytest tests (3 consecutive runs green, ~3 s): total latency ≈ max not sum, order/user-id propagation, per-call timeout isolation and bounded total latency, downstream cancellation on timeout and on request cancellation, exception naming, all-down page, empty dependency set, bulkhead shedding / release / queue-wait / expiry / blast-radius, argument validation, and the HTTP layer (happy path, slow service → 200 with degraded section, downstream 503, concurrent vs sequential, bad ids rejected before any downstream call). 12 hand-made mutants, all caught.
**Not verified:** behaviour under real network failures (connection resets, slow-loris), many concurrent BFF requests against real processes (only the in-process bulkhead test), circuit breaking / retries (not built — a degraded section is retried on the next page load only), caching, auth.
