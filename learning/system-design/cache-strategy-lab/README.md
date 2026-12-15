# Cache Strategy Lab: cache-aside vs write-through vs write-behind

One scripted workload (80% reads / 20% writes, 80% of traffic on 20% of keys) run against a `SlowDB` (fake latency via `time.sleep`) behind each strategy.

```bash
pip install pytest
pytest                          # 11 tests incl. crash-loses-data and failed-flush requeue
python bench.py                 # --latency 0.3 matches the brief; default 0.05 keeps it quick
```

The cache is `MiniRedis`, an in-process stand-in with the redis-py `get/set/delete` surface. Real Redis was **not run** here (no server available); `redis.Redis(decode_responses=True)` should drop in, but that is untested.

## Result (200 ops, 36 writes, 20 keys, DB 50 ms, flush 1 s)
| strategy | total s | avg read ms | avg write ms | DB lag s | acked writes lost on crash |
|---|---|---|---|---|---|
| cache-aside | 4.85 | 18.5 | 50.5 | 0.00 | 0 |
| write-through | 3.68 | 11.4 | 50.4 | 0.00 | 0 |
| write-behind | 1.86 | 11.4 | 0.0 | ~0.25 (up to flush interval) | 10 of 10 in the burst test |

(One run; timings vary by machine. Tests assert the behaviours, not these numbers.)

- Cache-aside reads cost more because every write evicts the key, so the next read of a just-written key misses again. Write-through keeps the cache warm.
- Writes cost the same in both (one DB round trip). Cold-key first reads are equally slow in both.
- Write-behind writes are free to the caller and DB writes drop 37 -> 2 through coalescing (last write per key wins, one batched round trip). The price: the DB lags by up to the flush interval, and a crash drops everything unflushed even though callers were told "success".
- "DB lag" is measured by a second reader polling the DB directly, so it is the staleness any other consumer of the DB (reports, other services) sees. Readers going through the cache were always fresh in all three.

## Design choices
- **Cache-aside deletes on write, doesn't update.** One source of truth for the value; a failed DB write leaves the cache untouched (tested). Known gap: a slow concurrent reader can refill the key with a pre-write value after the delete. Mitigate with a short TTL (not implemented here) or versioned keys.
- **Write-through writes DB first, then cache**, so a failed DB write can't leave a phantom cached value. The reverse failure (DB ok, cache set fails) leaves a stale cache entry; TTL is the safety net.
- **Write-behind** read path checks pending writes first, so the writer gets read-your-writes even if the cache evicts. Failed flushes requeue without overwriting newer writes (tested).

## Verdicts
- **Product catalog** (read-heavy, seconds of staleness OK): **cache-aside** with a TTL plus explicit invalidation on price/stock edits. Simple, cheap, tolerant of cache failure. Stock count on a flash sale is the exception; read that from the DB or use write-through.
- **Bank balance** (writes must never be lost): **not write-behind**. The DB is the authority and the write must be durable before ack. Use write-through (or cache-aside) over a transactional DB; for balances I'd skip caching the value used for debits at all.
- **Like counter** (cheap to lose, reads fast): **write-behind**, ideally with a durable queue/log (e.g. Redis `INCR` + periodic flush). Losing a few seconds of likes is cheaper than a DB hit per click.

Not covered: cache stampede (single-flight / jittered TTL), TTLs, multi-process writers.
