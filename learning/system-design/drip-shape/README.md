# DripShape — leaky-bucket traffic shaper (FastAPI)

A **shaper** queues requests and releases them at a constant rate; it only rejects (HTTP 429 + `Retry-After`)
when the queue is full. Contrast with a token bucket, which permits bursts and rejects the excess immediately.

- `dripshape.py` — `LeakyBucket` (virtual scheduling: each admitted request gets the next free slot,
  O(1), no background task) and `Shaper` (asyncio wrapper with injectable clock/sleep).
- `app.py` — `GET /work` goes through the shaper.

Idle time banks no credit (a burst after silence is still spaced), and rejected requests consume no slot.

## Verified
`python -m pytest -q` — 13 tests (spacing, overflow, drain, idle, output-rate invariant on irregular arrivals,
real HTTP burst of 8 → 5×200 + 3×429 spread over ≥150 ms). Mutation check: 11 mutants, all caught.

## NOT verified
- Single process only; the queue is in memory, so multiple workers each shape separately (a shared shaper needs Redis).
- Queued requests hold a connection open while waiting; client timeouts shorter than the queue delay are not handled.
- Timing tests use real sleeps with loose bounds; no load test was run.
