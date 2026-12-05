# Connection Pool & Backpressure Simulator

A bounded connection pool in front of a fake slow database (`time.sleep(0.5)`), load-tested with far more concurrent requests than slots. Shows how a system degrades under overload and compares two strategies.

## Run

```bash
python load_test.py                  # 50 requests vs 5 slots, both strategies
python load_test.py --requests 100 --pool-size 10 --max-waiters 20
python -m pytest -q                  # 10 tests
```

## Design

| Piece | Choice | Why |
|---|---|---|
| Slots | `queue.Queue` holding ints `0..N-1` | Thread-safe, blocking `get(timeout=...)` gives timeouts for free |
| Backpressure | `acquire_timeout` -> `PoolExhaustedError` | Callers fail fast instead of hanging forever |
| Load shedding | `max_waiters` -> `LoadShedError` | Reject instantly once the wait queue is full |
| Release | `try/finally` in `query_with_pool` | A failing query must never leak a slot |

`acquire()` tries a non-blocking `get_nowait()` first, so callers that find a free slot are never counted as waiters (otherwise a burst could be shed while slots are free).

## Measured results (50 requests, 5 slots, 0.5s query, 2s timeout)

| Strategy | Immediate | Queued then OK | Timed out | Shed | Avg wait | Max wait | Failures |
|---|---|---|---|---|---|---|---|
| Backpressure (timeout only) | 5 | 20 | 25 | 0 | 1.50s | 2.01s | 50% |
| Load shedding (max 10 waiters) | 5 | 10 | 0 | 35 | 0.15s | 1.00s | 70% |

Throughput is capped at pool_size / query_time = 10 queries/s either way. Shedding trades availability for latency: more refusals, but they are instant and the system finishes sooner.

## Interview notes

- **Pool exhausted?** Requests queue; unbounded queue means exploding latency. Use timeouts + a queue cap + a 503.
- **Sizing:** DB max connections / app instances, and query duration (Little's law: concurrency = rate x latency). Bigger is not better: too many connections contend on DB CPU/locks.
- **Backpressure vs shedding:** make callers wait vs reject excess immediately (latency vs availability).
- **Graceful degradation:** timeouts everywhere, circuit breakers, queue limits, shed low-priority first, clear errors.

## Limitations

Simulation only: real pools also validate/recycle connections, handle disconnects, and expose metrics. Timing assertions in tests use generous margins but can still be flaky on a heavily loaded machine.
