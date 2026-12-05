# QuotaGuard: multi-tenant fair queuing

One shared worker pool (2 workers x 50 ms of "work" per request, about 40 req/s). Tenants identify via `X-Tenant-ID`. Tenant **a** sends 10x the traffic of **b** and **c**.

```bash
pip install -r requirements.txt
pytest
python loadtest.py                                   # the before/after comparison
POLICY=wfq WEIGHTS=paid:3,free:1 uvicorn app:app     # run it
```

## Before / after (burst: a=100, b=10, c=10 requests, interleaved arrival)
| | a p95 | b p95 | c p95 |
|---|---|---|---|
| FIFO + generous token bucket (**before**) | 3179 ms | 3427 ms | 3426 ms |
| Weighted fair queue, equal weights | 3253 ms | **921 ms** | **892 ms** |
| WFQ, weights a=1 b=3 c=3 | 3313 ms | **659 ms** | **710 ms** |

Total time is unchanged (~3.4 s): fair queuing is **work-conserving**. It reorders the same work rather than rejecting any, so the noisy tenant is slowed but never dropped. Numbers vary by machine; the test asserts only that b/c p95 falls below 60% of FIFO.

## The two designs
- **Per-tenant token bucket (`bucket.py`)** limits each tenant independently. Set generously, it does nothing for a shared bottleneck (rows above). Set tightly, it protects others but rejects the noisy tenant even while capacity sits idle, and static limits need retuning as tenant count changes.
- **Weighted fair queue (`fairqueue.py`)**: per-tenant virtual finish time `max(V, last_finish) + cost / weight`; serve the smallest. Higher weight means a larger share (tested: 3:1 weights yield a 75/25 split). `max(V, ...)` stops an idle tenant banking credit; per-tenant depth limits give backpressure (429 + `Retry-After`).

Note: the task brief said "lower weight = served sooner". In WFQ it is the opposite: weight is the *share*, because finish time advances by `cost / weight`.

## Scaling out (not implemented)
- **Per-instance queues + consistent hashing of tenant -> instance:** each tenant's fairness is exact on its instance, no shared state; uneven when instances hold different tenant mixes, and instance loss moves tenants.
- **Shared Redis-backed queues/counters:** fairness is global, but every request pays a round-trip and Redis becomes a critical dependency.

## Security notes
`X-Tenant-ID` is client-supplied here, so any caller can claim a heavy tenant's weight. A real gateway must derive tenant identity from an authenticated credential. The header is validated (`^[a-z0-9_-]{1,32}$`), buckets are capped (`max_tenants`), and queue depth is bounded per tenant.

## Limits
Single process; cost per request is a constant 1 (the queue accepts a `cost`, but the API doesn't expose it); no request cancellation handling beyond future cancellation.
