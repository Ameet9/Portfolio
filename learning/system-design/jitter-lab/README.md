# JitterLab — retry backoff strategies and the thundering herd

Five strategies as pure functions `(attempt, previous_delay, rng) → delay`: fixed, exponential, **Full**, **Equal** and **Decorrelated** jitter (the AWS Architecture Blog definitions), plus a deterministic virtual-time simulator: N clients all fail at t=0, the server accepts a fixed number of calls per time bucket (and nothing during an optional outage), and rejected clients retry per their strategy until they succeed or give up. It reports total requests, mean attempts, give-ups, finish time, the per-bucket histogram and the **retry peak** (the first burst is identical for every strategy, so the peak that matters excludes it).

## Verified
`python -m pytest -q` — 22 tests: range/cap/floor checks for each strategy, determinism per seed, exact lockstep histograms for fixed delay (200/150/100/50), exponential without jitter still retrying as one herd (retry peak 150), jitter lowering retry peak, total requests and finish time, outage recovery, give-up accounting, validation, the previous-delay hand-off. Mutation check: 25 mutants, 24 caught; the survivor (`finish = t` instead of `max`) is equivalent because events are processed in time order.
`python demo.py` (500 clients, 50 served per 100 ms, base 0.2 s): fixed 2 750 requests / 9.0 s; exponential 2 750 / 102 s; full jitter 1 660 / 2.1 s; equal 1 638 / 2.8 s; decorrelated 1 215 / 2.3 s (retry peaks 450 / 450 / 308 / 450 / 131).

## NOT verified
- A simulation of an idealised server, not a real network: no latency, no server-side queueing, no client timeouts.
- With a small base delay relative to the 100 ms bucket, equal and full jitter can still bunch their *first* retry into one or two buckets (retry peak 450 for equal in the demo); the clearer win is fewer total requests and earlier completion. Results depend on base, cap, bucket size and capacity, and I ran one seed in the demo.
- No circuit breaker, retry budget or idempotency-key logic; for payments retries need idempotency keys.
