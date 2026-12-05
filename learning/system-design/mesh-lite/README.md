# MeshLite: a mini service-mesh sidecar

A separate FastAPI proxy that sits in front of backends and handles cross-cutting concerns so the backends don't have to. Service A just calls its local sidecar; Service B (v1/v2) is a trivial JSON app.

```bash
pip install -r requirements.txt
pytest
python loadtest.py        # 100 requests in-process: split, retries, failures

# as real separate processes
VERSION=v1 python -m uvicorn backends:b_app --port 9001 &
VERSION=v2 python -m uvicorn backends:b_app --port 9002 &
export MESH_TOKEN=...     # required; the sidecar refuses to start without one
UPSTREAMS="v1=http://127.0.0.1:9001@80,v2=http://127.0.0.1:9002@20" python -m uvicorn sidecar:app --port 8000
curl -H "X-Mesh-Token: $MESH_TOKEN" localhost:8000/hello
```

## What the sidecar does
| Concern | Implementation |
|---|---|
| Handshake (mTLS-lite) | Pre-shared `X-Mesh-Token`, compared in constant time (`hmac.compare_digest`); the token is stripped before the request reaches the backend |
| Retries | Up to 3 attempts on 5xx or connection errors, backoff 50 ms then 100 ms; each attempt re-picks an upstream |
| Traffic splitting | Weighted random choice between v1 and v2 (canary / A-B at the proxy, no app changes) |
| Observability | `X-Mesh-Upstream` and `X-Mesh-Attempts` response headers; `/_mesh/stats` (token-protected) |

**Idempotency:** `POST`/`PATCH` are *not* retried unless the caller sends an `Idempotency-Key`; a blind retry could create a duplicate order (tested).

## Result (`python loadtest.py`, seeded; each backend fails 20% of calls)
- Split: v1 80 / v2 19 of 99 successes (config 80/20; 1000-request test stays within 75-85%)
- 16 requests needed a retry, and only 1 of 100 failed after 3 attempts (expected ~0.8% = 0.2^3). Service A never saw the other failures.
- A real 3-process run (2 backends + sidecar over HTTP) was also checked: 403 without a token, 17/3 split over 20 requests.

## Trade-offs to be able to discuss
- **Sidecar cost:** an extra network hop (latency) and more moving parts, in exchange for one consistent policy layer instead of 20 copies of retry logic.
- **mTLS vs this:** a shared secret proves nothing about *which* service is calling, can't be rotated per-service, and leaks wholesale if one peer is compromised. mTLS gives per-workload identity and verifies both sides.
- **Retry amplification:** unbounded retries across layers multiply load during an outage; a production mesh adds retry budgets and circuit breaking (see `../circuit-breaker`).

## Limits
Plain HTTP between app and sidecar (loopback only); no streaming bodies (request/response are buffered); no health checking or outlier ejection; weights are static.
