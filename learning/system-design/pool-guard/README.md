# PoolGuard: Connection Pool Exhaustion Lab

A FastAPI service that reaches Postgres two ways, load-tested with 50 concurrent requests:
`/naive` opens a connection per request, `/pooled` borrows from a bounded pool.

```bash
pip install -r requirements.txt
pytest                      # sizing math, pool behaviour, and the end-to-end claim
python loadtest.py          # fake DB, in-process (no Docker needed)

# against real Postgres (max_connections=15):
export PGPASSWORD=...       # required; nothing is hard-coded
docker compose up -d
DB_MODE=postgres uvicorn app:app &
python loadtest.py --url http://localhost:8000
```

`DB_MODE=fake` (default) uses `fake_pg.py`, which enforces `max_connections=15` and models connect cost, so the lab runs anywhere. The Postgres path (`DB_MODE=postgres`) has **not been run in this environment** (no Docker or `psycopg2` available); only the fake backend is verified.

## Result (fake DB, 50 concurrent x 3 rounds, pool size 10)
| | requests | errors | p95 | req/s |
|---|---|---|---|---|
| `/naive` | 150 | 105 (70%) | 118 ms | 408 |
| `/pooled` | 150 | 0 (0%) | 292 ms | 164 |

- Naive hits the server ceiling and gets refused. Its low p95 is flattered because failures return fast.
- Pooled has zero errors; latency is higher because excess requests **queue** for a connection. That is backpressure, bounded by `POOL_TIMEOUT_S`, after which callers get a 503 instead of hanging.
- Numbers vary by machine; the tests assert the claim (naive errors > 0, pooled errors = 0, peak <= 15), not exact timings.

## Little's Law
`connections in use ~ request rate x avg query time` (`sizing.py`).
200 req/s x 15 ms = 3 on average; with 2x headroom for variance, pool of ~6, not hundreds.
Pool ceiling: `size / query time` = 10 / 0.05 s = 200 req/s.

## Notes
- `pool.py` is a small queue-based pool rather than `ThreadedConnectionPool` because the latter raises immediately when exhausted; the wait-then-fail-fast timeout is the production behaviour worth demonstrating.
- Total DB connections = app instances x pool size. Past a few instances put PgBouncer in front.
- An async driver (`asyncpg`) avoids dedicating a thread per in-flight query.
