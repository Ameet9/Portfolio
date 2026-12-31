# WindowGuard — sliding-window-counter rate limiter on Redis

Two limiters over a tiny `Store` interface (`MemoryStore`, `RedisStore`): `FixedWindowLimiter` (INCR a per-window key) and `SlidingWindowCounter`, which estimates the rolling count as `prev * (1 - elapsed_fraction) + cur`. A request is admitted by INCR-ing first and DECR-ing if it is rejected, so the check-and-count is atomic without Lua. `app.py` is a FastAPI middleware returning `429` + `Retry-After` (computed, not guessed) and `X-RateLimit-Remaining`; client identity is a validated `X-Client-Id` header or the peer address; the store failing is **fail-open by default** (configurable to fail-closed).

## Verified
`python -m pytest -q` - 29 tests: boundary-burst reproduction (fixed window admits 100 + 100 across a boundary; the sliding counter admits fewer than 10 in the second burst), remaining never negative and rounded down, `retry_after` checked by stepping the clock to just before and just after it, key TTL outliving the next window, input validation, client-key sanitising, HTTP 429/headers, fail-open/fail-closed, and 8 concurrent threads against a real TCP server (the repo's MiniRedis) never exceeding the limit.
Mutation check: 32 mutants, 30 caught (one survivor found a gap, which I closed with the round-down test). The 2 survivors (`min(wait, boundary)` and `need <= 1`) are equivalent: the value they guard is already clamped to the window boundary on the other path.

## NOT verified
- The Redis tests run against **MiniRedis** (this repo's RESP2 server), not real Redis - no cluster, no replication, no network faults. I added `DECRBY` to MiniRedis for this project.
- INCR-then-DECR can transiently count a rejected request, so a concurrent request may be falsely rejected in that instant (it errs towards rejecting, never towards over-admitting).
- The sliding estimate assumes requests were spread evenly across the previous window; a burst at its very start is under-weighted. This is an approximation, not an exact log.
- No load test of throughput and no auth on the demo app.
