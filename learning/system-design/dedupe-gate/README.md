# DedupeGate — request coalescing (singleflight) against cache stampedes

`SingleFlight.do(key, fn, timeout=None)`: the first caller for a key starts the real work, every caller that arrives while it is in flight awaits the **same** task and gets the same result (or the same exception). The work runs in its own task behind `asyncio.shield`, so one waiter being cancelled or timing out never kills the call the others depend on. The key is released in a `finally`, so a failure does not leave later callers stuck, and errors are never cached. An optional short TTL cache (injectable clock) serves the "second wave" that arrives just after the call finished. `app.py` serves the same 2 s-style backend at `/naive/{key}` and `/slow-data/{key}` (coalesced), with `/stats`, 502 for a failed backend, 504 for a waiter timeout, and key validation.

## Verified
`python -m pytest -q` — 22 tests: the problem first (20 concurrent calls = 20 executions), then 20 callers sharing 1 execution and getting the identical object, different keys not sharing, errors delivered to all waiters and the key freed, retry after failure, errors not cached with a TTL, first caller cancelled / a waiter timing out without affecting the others, hung work bounded by waiter timeouts, TTL boundary (expires exactly at `ttl`), per-key TTL, and HTTP: 20 naive requests ran the backend 20 times while 20 coalesced requests ran it once and returned one `computed_at`.
Mutation check: 23 mutants (16 core + 7 app), 21 caught. The 2 survivors are equivalent: `ttl >= 0` would store an entry that is already expired on arrival, and not deleting a stale entry only delays its replacement.

## NOT verified
- Single process only. The distributed version (Redis lock for "who does the work" + pub/sub or polling for "it's ready") is **not built**; coalescing across 3 instances is just described here, not demonstrated.
- Tests use short sleeps (50 ms) rather than the 2 s in the brief; timing is not the assertion, execution counts are.
- A hung call is never aborted: waiters can time out, but the work keeps occupying the key until it finishes (a per-call deadline inside `fn` is the caller's job).
- The cache has no size cap or eviction beyond per-key replacement.
