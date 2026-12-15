# Cache Shield: cache-aside + stampede protection

```bash
docker compose up --build
python loadtest.py            # 20 concurrent requests for one cold key, protection off then on
pytest                        # no Redis needed (in-memory fake KV)
```

## Pattern
`GET` key -> miss -> **`SET lock:key token NX EX 5`** -> winner double-checks the cache, loads, `SET`s with TTL `60 + rand(0..10)`, releases the lock. Losers poll the cache every 50 ms until the value appears.

| Decision | Why |
|---|---|
| Cache-aside (app owns the logic) | Cache failure/shape stays an app concern; DB is the source of truth. Write-through/behind would put the cache in the write path. |
| `SET NX EX` lock | One atomic command; the `EX` means a crashed holder self-heals after 5 s instead of deadlocking. |
| Random token + Lua compare-and-delete | A slow holder whose lock expired must not delete the *next* holder's lock. |
| Double-check after acquiring | A waiter that wins the lock right after the previous holder filled the cache would otherwise reload. |
| TTL jitter | Keys cached together would expire together (a second, cross-key stampede). |
| Fail open after 6 s | If the lock holder is stuck, load directly: slower DB load beats failed requests. |
| Loader error | `finally` releases the lock so the next request retries immediately. |

## Verification
Unit tests with 20 threads: protection off -> many loader calls; on -> exactly 1 and all 20 callers get the value. Also: TTL jitter bounds, lock expiry set, ownership-safe unlock, release on loader exception, fail-open on stuck lock, invalidation.
The Docker/Redis path (`loadtest.py` against real Redis) was not run in the build environment; the logic is tested against a fake implementing the same commands.

## Limits
Single Redis node: the lock is not safe across failover (see Redlock debate); fine for cache coalescing since the worst case is a duplicate load. Polling, not pub/sub, wakeups. `None` values are not cached (no negative caching). Stale data until TTL or `DELETE /products/{id}/cache`.
