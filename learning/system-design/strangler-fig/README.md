# Strangler Fig migration simulator

A legacy monolith (`/users`, `/orders`, `/products`) is replaced one slice at a time. A **facade proxy** sits in front, and a JSON file decides, per resource, who serves each request. Nothing is rewritten in one go, and every step is reversible by editing the file.

```
client ─► proxy :8000 ──routes.json──► legacy monolith :8100   (everything, at first)
                         ├─ users  ──► users-v2  :8101          (strangled first)
                         └─ orders ──► orders-v2 :8102          (strangled second, by config alone)
              all three share one SQLite database
```

```bash
pip install -r requirements.txt
python -m pytest -q      # 17 tests
python demo.py           # 4 real processes, ~10 s
```
`routes.json`: `{"users": {"mode": "new"}, "orders": {"mode": "canary", "percent": 30}}`. Modes: `legacy`, `new`, `canary` (percentage), `shadow`.

## What the proxy does
| Behaviour | Why |
|---|---|
| Config-driven, hot-reloaded on file change | Migration is a series of small, reversible config edits, never a redeploy |
| **Bad config keeps the last good one** (error recorded) | A typo in a routing file must not become an outage. Schema-validated: modes, `percent` 0-100, `default` must be legacy |
| **Canary is sticky**: `md5(resource:key) % 100 < percent`, key = `X-Routing-Key` or client IP | The same user always gets the same side (no flipping between two behaviours); buckets differ per resource |
| **Shadow mode**: serve legacy, replay GETs on new, record any difference at `/_proxy/diffs` | Proves parity on real traffic *before* cutover. Writes are never replayed into a second system |
| **Fallback to legacy** when new is down/5xx/timeout, for GET/HEAD | Idempotent reads are safe to retry elsewhere |
| **Writes only fall back on connection refused** (never reached new); a 5xx/timeout on a write returns 502 | Outcome unknown, so retrying could double-write. The client must decide |
| **Circuit breaker** per resource: 3 consecutive failures open it for 10 s | Stops hammering a dead service and removes its timeout latency; a probe goes through after the cooldown |
| 4xx from new passes through | A 404/422 is an answer, not a failure (a test checks 6 of them do not trip the breaker) |

## Demo output (real processes)
```
2) users -> new
  GET /users/999   -> 404 served-by=new    <- proper 404 now   (legacy: 200 with {"error": ...})
  POST /users bad email -> 422 served-by=new (legacy would have accepted it)
3) kill the users service
  GET /users/1     -> 200 served-by=legacy (fallback)
4) orders -> canary 30%: 200 different users -> {'legacy': 140, 'new': 60}; the same user 20 times -> {'legacy'}
5) typo in routes file -> still routing with the last good config
```
(Canary landed on 30.0% of 200 sampled keys; the unit test checks 5,000 keys fall in 27-33%.)

## Trade-offs (the interview part)
- **If the new service fails:** reads fall back and the breaker opens; writes get a 502 rather than a risky retry. What I did *not* build: automatic rollback on error-rate or latency thresholds; rolling back here is a human editing the file (or one more small component).
- **Rollback:** set the mode back to `legacy`. It works *only because* the shared database means legacy sees everything new wrote (tested: a user created through new is readable through legacy).
- **Shared database, the classic gotcha.** Here new and old read and write the same tables, so there are no sync bugs, but the new service is welded to the legacy schema, and legacy can't be allowed to evolve it. I kept uniqueness (email) as an *application* rule in new because adding a UNIQUE index could break legacy writers that rely on duplicates being allowed. The real exit is a data-ownership cut: new owns its tables, and changes flow back through dual writes, change-data-capture or events. That is the hard part of real migrations and is not simulated here.
- **Contract drift.** The new services return the same success-path JSON so clients don't change. Where behaviour *differs on purpose* (404 vs 200+error body, 422 vs accepting garbage), clients that relied on the quirk break, and shadow mode is how you find them early.
- **Order of migration:** pick the slice with the fewest dependencies and the clearest boundary (users, then orders, which needs users to exist). Orders-v2 checks `user_id` in the shared table, a coupling that would become an API call once data is split.

## Limits
Local SQLite only; no auth, TLS, or rate limiting on the proxy; buffers whole bodies in memory; no streaming, WebSockets or per-header routing rules; breaker state and shadow diffs live in process memory (lost on restart, not shared across proxy replicas); shadow diff compares raw bytes, so JSON key order or timestamps would show as false differences; `X-Routing-Key` is trusted from the caller. One proxy is itself a single point of failure: run replicas behind a load balancer.
