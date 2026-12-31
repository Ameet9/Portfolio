# HedgeRunner — tail-latency reduction by request hedging

`hedged_call(backends, delay)` starts the first replica; if nothing has answered after `delay` it starts the next one (up to `max_attempts`), the first success wins and every loser is cancelled and awaited. A **failed** attempt launches the next one immediately (that is a retry, not a hedge). External cancellation cancels every in-flight attempt. `HedgeStats` counts requests, hedged requests, extra calls (the load cost), cancellations, failures and winner latencies. Only safe for idempotent requests.

## Verified
`python -m pytest -q` — 14 tests (no hedge when the primary is fast, hedge beats a slow primary and cancels it, failure-triggered retry without waiting, all-fail raises the last error, attempt cap, zero delay, cancellation propagation, validation, nearest-rank percentiles, and a scaled-down simulation: 10% slow calls, hedge at 25 ms → p99 cut to under 60% of baseline while the median moved < 20 ms). Mutation check: 21 mutants, 20 caught; the survivor is a defensive skip of an already-cancelled task that cannot be reached.
`python demo.py` (400 requests, 5% of calls take 250 ms instead of 10 ms): baseline p99 261 ms; hedging at the baseline p75 (8% hedge rate, 32 extra calls) → p99 48 ms. Hedging at the baseline **p95** never fired (0% hedge rate, p99 unchanged), because the p95 delay *is* the slow latency: the delay must sit above the typical latency but well below the tail.

## NOT verified
- Simulated replicas with `asyncio.sleep`; no real network, no correlated slowness (if both replicas are slow for the same reason, hedging cannot help).
- Timing tests use real sleeps with generous margins; numbers are single runs, not statistics.
- No budget cap (e.g. 'hedge at most 5% of requests') and no non-idempotent-request guard — callers must only hedge safe reads.
