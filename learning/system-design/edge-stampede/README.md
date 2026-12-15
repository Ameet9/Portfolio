# Edge Stampede: Nginx cache, a thundering herd, and the fix

A deliberately slow origin (2 s per product) behind an Nginx edge cache. `experiment.py` warms one key, waits for the TTL to expire, then fires 50 concurrent requests at it and asks the origin directly how many actually arrived.

```bash
pip install -r requirements.txt
pytest                                  # 6 tests; +1 integration test when nginx is available
NGINX_BIN=/path/to/nginx python experiment.py
docker compose up --build               # the brief's Docker path (untested, see below)
```

## What is compared
| mode | Nginx directives |
|---|---|
| no protection | `proxy_cache_lock off` |
| request coalescing | `proxy_cache_lock on; proxy_cache_lock_timeout 5s` |
| lock + stale-while-updating | above + `proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504` |

Every response carries `X-Cache-Status: $upstream_cache_status` (MISS / HIT / EXPIRED / STALE / UPDATING). The cache key is the request URI; the TTL is short (3 s in the experiment, 10 s in the Docker config) so expiry fits inside a test. A last scenario kills the origin after warm-up and lets the entry expire, to compare `use_stale` on vs off.

## Expected behaviour (from the Nginx docs, not yet measured by me)
- Without the lock every concurrent request on an expired key goes upstream: origin hits ~ N.
- With `proxy_cache_lock on`, one request fetches and the rest wait (up to the lock timeout) for it: origin hits ~ 1, but the waiters see the full ~2 s latency.
- Adding `use_stale updating` lets those waiters get the stale copy immediately while one request refreshes in the background: origin hits ~ 1 with low latency.
- With the origin down, `use_stale error ...` serves the stale entry; without it the client gets a 502.

## Results
**Not run yet.** This environment has no Docker or system nginx. I downloaded the official nginx 1.28.0 Windows build into a scratch folder to run `experiment.py`, but that run was not permitted, so there are no measured numbers here. Run it yourself (`NGINX_BIN=... python experiment.py`) and paste the table in this section. The config rendering, the origin, and the committed `docker/nginx.conf` are covered by unit tests (6 pass); the integration test that asserts "lock => exactly 1 origin hit" is skipped without nginx.

## Caveats
- `docker-compose.yml` and `docker/Dockerfile.api` are written but never built or run.
- The origin is FastAPI/uvicorn instead of the brief's Flask (no extra dependency; async sleep lets concurrent requests overlap).
- `proxy_cache_lock` only helps within one Nginx instance; each edge node has its own lock. Other defences: jittered TTLs, probabilistic early refresh, `stale-while-revalidate`.
- `proxy_cache_lock_timeout` expiry makes waiters go upstream anyway, so a slow origin can still see a partial stampede.
