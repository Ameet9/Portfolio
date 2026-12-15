# Webhook Dispatcher

At-least-once webhook delivery: retries with exponential backoff + jitter, a dead-letter queue, HMAC-signed requests, and a receiver that dedupes by event id.

```bash
pip install -r requirements.txt
pytest                 # 15 tests
python demo.py         # 40 events vs a flaky receiver, in-process, no real sleeping

# as services
WEBHOOK_SECRET=$(python -c "import secrets;print(secrets.token_hex(32))") SUBSCRIBER_URL=http://localhost:9000/hook \
  uvicorn app:create_app --factory
```
The two-process path is wired but I only verified the in-process route (tests and `demo.py`); I did not start two uvicorn servers.

## Demo result (receiver: 30% 500s, 10% hangs, 10% processed-but-response-lost; 5 attempts, 0.2 s timeout)
```
events=40 delivered=40 (after retry: 17) dead-lettered=0
receiver side effects=40 duplicates ignored=3
```
Exactly 40 side effects for 40 events: the 3 duplicates came from lost responses and the receiver ignored them. That is at-least-once on the wire + idempotency = effectively once. The tests force the DLQ path (always-500, permanent 4xx, wrong secret).

## Design
| Concern | Choice | Why |
|---|---|---|
| Retry delay | `min(cap, base*2^(n-1)) + uniform(0,1)` | Give a struggling receiver room to recover; jitter de-synchronises many failed events (thundering herd). Cap stops waits growing unbounded. |
| What retries | network error, timeout, 5xx, 408, 429 | Transient. Other 4xx (incl. 401 bad signature) are permanent, so go straight to the DLQ instead of burning attempts. |
| Give-up | `max_attempts` then `dead_letter_events` row with reason | Failure becomes visible and replayable (`POST /dlq/{id}/replay`), not infinite silent retry. |
| Signing | HMAC-SHA256 over `timestamp.rawbody`, constant-time compare, 5-min skew window | Authenticity + integrity; the timestamp blocks replay of a captured request. |
| Idempotency | `X-Event-Id`, receiver keeps processed ids | Retries mean duplicates are normal; dedupe belongs at the consumer. |
| Subscriber URL | server config, **not** request body | A caller-supplied URL would be SSRF. Event ids are regex-validated. |
| Secret | `WEBHOOK_SECRET` env, fails fast if missing | Nothing hard-coded; tests use an obviously fake value. |

## Failure analysis / limits
- **Dispatcher crash mid-retry loses in-flight work.** Events run as FastAPI background tasks and are not persisted before ack, so `202` is not durable. A production version writes the event to a table/queue *first* and has workers lease and retry from it (transactional outbox). This is the biggest gap.
- Delivery is sequential per event and unordered across events; no per-subscriber rate limit or circuit breaker, so a dead subscriber still gets `max_attempts` calls per event.
- The receiver's dedupe set is in memory and unbounded; real ones use a DB unique key with a TTL.
- `Retry-After` headers are ignored; single subscriber; no auth on the dispatcher's own API (it would sit behind internal auth).
- "Hang" in the demo is a sleep inside the ASGI app; the timeout is enforced with `asyncio.wait_for`, since httpx timeouts don't apply to the in-process transport.

## Interview crib
At-most-once = fire and forget (may lose); at-least-once = retry until ack (may duplicate); exactly-once end-to-end isn't achievable, so make the consumer idempotent. Fixed-interval retries hammer a sick service; exponential backoff backs off; jitter prevents retry storms.
