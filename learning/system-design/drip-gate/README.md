# DripGate — leaky-bucket traffic shaper (with a token bucket for comparison)

**Leaky bucket** = a bounded FIFO plus **one worker that releases one request every 1/rate seconds**. Input may arrive in any burst; the bucket holds up to `capacity`;
overflow is rejected (HTTP 429 + `Retry-After`). The *output* is smooth, which protects a fragile downstream. **Token bucket** lets a burst of `capacity` through at once, then limits
the average rate — good for bursty-but-polite clients, not for a downstream that cannot take spikes at all.

```
python demo.py     # burst of 100 requests -> capacity 20 queue (+ a couple drained while the burst is still arriving)
burst of 100: accepted=22 rejected(429)=78
processed=22  mean drip interval=30.2 ms (target 20.0)  stdev=2.96 ms  max=32.5 ms
```

## Design notes
- The bound is checked by hand (`len(queue) >= capacity`), so the overflow rule is visible rather than hidden in a library.
- The worker keeps a fixed time grid (no drift from processing time) **and** never releases two items closer than 90 % of the interval, even after a late wake-up. Without that floor a stalled loop "catches up" with a burst — the exact thing a shaper exists to prevent (my first version did this; the smoothness test caught it).
- A raising handler is swallowed per item so one bad request cannot stop the leak; `stop()`/`start()` model a supervisor restart; if the worker is *dead*, the queue fills and callers get 429s (tested).
- Endpoints require a bearer token (≥16 chars, constant-time compare). In-process state: with several API servers each would have its own bucket — use shared state (Redis sorted set / Lua) for one global limit. Not implemented.

## Measured, honestly
- **On this Windows machine the configured 50 drips/s (20 ms) produced ~30 ms spacing**: asyncio sleeps are quantised by the OS timer (~15.6 ms steps), so the effective rate is *below* the configured one. The safety property (never faster than configured; stdev ≈ 3 ms) holds; the throughput does not. On Linux the timer resolution is much finer — I did not measure it.
- Burst of 100 against capacity 20: 22 accepted, 78 rejected (a couple of slots free up while the 100 requests are still being admitted).

## Verification
- 17 tests pass (repeated 3×, timing-sensitive tests use ≥ 20 ms intervals and generous bounds): overflow, FIFO order, smooth output, drip rate independent of backlog size (400 vs 900 queued process the same count), failing handler, dead/restarted worker, token-bucket burst of 20 at one instant vs leaky spacing, HTTP 429 + Retry-After, metrics, auth.
- Mutation checks, all caught: no capacity check, no spacing floor, handler error kills the loop, LIFO, uncapped tokens, rejections not counted, missing Retry-After.
- Not done: Redis-backed shared bucket, adaptive leak rate (slow down on downstream latency), the load test via `httpx` against a real uvicorn process (the demo and tests use an in-process ASGI transport), a plotted drip graph (summary statistics only).
