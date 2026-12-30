# ShedGuard: a backpressure gateway that sheds load instead of queueing forever

A FastAPI gateway in front of slow work (simulated at 0.5 to 2 s). It admits a bounded backlog, serves it by priority, and rejects the rest immediately with `503` and `Retry-After`.

```bash
pip install -r requirements.txt
uvicorn --factory app:create_app --port 8400      # POST /process, GET /metrics
python loadtest.py                                # burst + sustained overload, vs an unbounded queue
python -m pytest -q                               # 15 tests
```
Env: `SHEDGUARD_LIMIT` (20), `SHEDGUARD_WORKERS` (4), `SHEDGUARD_ADAPTIVE=1`, `SHEDGUARD_METRICS_TOKEN` (if set, `/metrics` needs `Authorization: Bearer <token>`; unset means an open demo).

## Why shed
By Little's Law (items in system = arrival rate × time in system), once arrivals exceed service capacity an unbounded queue and its latency grow without limit. Callers time out while you keep doing work nobody waits for. This gateway caps the backlog and answers the excess in a few milliseconds.

## Design (`gate.py`, no web framework)
| Mechanism | Detail |
|---|---|
| Bounded backlog | `limit` is the total queued across priorities. Running work doesn't count. |
| Priority-aware shedding | `low` is rejected at 50% of the limit, `normal` at 80%, `high` only when full, so headroom is kept for what matters. |
| Priority service order | high, then normal, then low, FIFO inside each class, with a fixed worker pool. |
| `Retry-After` | `ceil(depth × avg service time / workers)`, at least 1 s, so well-behaved clients back off. |
| Expiry | A request that waited longer than `max_wait` is dropped on dequeue and not processed (the client has surely timed out). |
| Caller cancelled | The queued item is skipped. |
| Metrics | Accepted, shed, expired by priority; queue depth; avg and p95 queue wait. |
| Adaptive limit (stretch) | `AdaptiveLimit` is AIMD: it shrinks ×0.8 when windowed p95 latency exceeds the target and grows +1 otherwise. |

## Measured (`loadtest.py`, service time scaled to 50-200 ms, 4 workers, limit 20, 300 requests: 10% high / 30% normal / 60% low)
**A) Everything arrives at once.** The unbounded queue took 10.2 s and `low` p95 was 9.5 s. ShedGuard took 1.1 s, and shed answers took about 3 ms at p95.
- **Limit:** only 9 of 30 `high` were served. Priority thresholds can't help when the whole burst lands in the same millisecond, because early arrivals fill the slots whatever their class. They protect headroom under *sustained* overload.

**B) Sustained ~2x overload for 5 s.**

| | ShedGuard | unbounded queue |
|---|---|---|
| high served / p95 | 30 of 30, 224 ms | 30 of 30, 238 ms |
| normal served / p95 | 90 of 90, 301 ms | 90 of 90, 352 ms |
| low served / p95 | 43 of 180, 1.7 s | 180 of 180, 4.9 s |
| finished after | 5.5 s | 10 s |

Under sustained overload the high and normal classes are unaffected, 76% of `low` is shed in about 3 ms, and the `low` requests that are served wait 3x less. The unbounded run still uses the priority order, so the comparison isolates the effect of shedding.

## Tests
- Per-priority thresholds, service order, and shedding that never waits.
- `Retry-After` growth, expiry on a fake clock, and downstream errors reaching the caller without killing the worker.
- Cancelled callers, `stop()` failing queued requests, and adaptive limit shrink, grow and floor.
- HTTP layer: 200, 503 with `Retry-After`, 400 for a bad priority, metrics, and the token check.
- Mutation check: giving every class the same threshold made the threshold test fail (it did not finish within my 60 s timeout), and disabling expiry failed the expiry test.

## Rate limiting vs shedding vs circuit breaking
- **Rate limiting** caps what one client may send.
- **Shedding** protects *this service's* capacity from total load.
- **Circuit breaking** stops calling a *dependency* that is already failing.
- Autoscaling is the slower backstop behind all three.

## Limits
- The downstream is `asyncio.sleep`. The adaptive limit is unit-tested but was not load-tested against a degrading backend.
- In-memory and single process, so the limit isn't shared across replicas.
- Starvation: `low` can be starved under sustained pressure. `max_wait` only bounds how long it waits.
- Priority comes from a client-supplied header. A real gateway must derive it from authenticated identity, or any client can claim `high`.
- Without a token, `/metrics` is open. The demo `/process` has no authentication.
