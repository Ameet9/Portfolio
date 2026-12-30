# BackpressureLab

One fast producer, one slow consumer, three policies on the same instrumented `queue.Queue`:

| policy | what put() does | consequence |
|---|---|---|
| `unbounded` | never blocks | nothing is lost, but depth and latency grow without limit (and in production, memory until OOM) |
| `block` | waits when full | **backpressure**: the producer is slowed to the consumer's pace; nothing lost, latency bounded by `capacity × work time` |
| `shed` | `put_nowait`, drop on `Full` | **load shedding**: producer never waits, latency stays bounded, excess work is dropped and counted |

Stats per run: accepted / dropped / consumed / failed, max depth, p50/p99 latency (enqueue → done), total time the producer was blocked. Time is injectable (`clock=`) so latency maths is tested deterministically.

```
python -m pytest -q     # 12 tests
python backpressure.py  # prints the comparison table
```

## Result of one real run (producer 1 item/ms, consumer 5 ms each, capacity 10, 200 items; this Windows machine)
| policy | accepted | dropped | max depth | p50 ms | p99 ms | producer finished |
|---|---|---|---|---|---|---|
| unbounded | 200 | 0 | 140 | 393 | 784 | 0.32 s |
| block | 200 | 0 | 10 | 63 | 65 | 1.02 s |
| shed | 69 | 131 | 10 | 58 | 61 | 0.32 s |

(The OS sleep granularity makes the real rates differ from the nominal ones; the shape is what matters. Numbers vary per run.)

## Which to choose
`block` when every item must be processed and the caller can wait (internal pipelines, batch jobs). `shed` when freshness beats completeness or the caller must never wait (metrics, UI events, an HTTP front door: reply 429/503 instead). `unbounded` almost never; if you use it, you need another limit somewhere else.

## Verified
- 12 tests pass (repeated 3 times, no flakes): exact shed accounting with a gate-controlled worker, producer really blocks and resumes, no loss under `block`, bounded depth, unbounded depth reaching 499, injected-clock latency, percentile maths, failed jobs counted without killing the worker, drain timeout, and an end-to-end experiment asserting the qualitative trade-offs.
- 8 mutants caught (shed blocking, queue unbounded, drops uncounted, blocked time ignored, latency measured from zero, worker dying on error, consumed uncounted, depth untracked). The "shed blocks" mutant is caught by a hang that times out (~40 s), not an instant failure.

## Not verified / notes
- Threads only; no asyncio variant, no multiple consumers.
- Memory growth for `unbounded` is shown via queue depth, not measured in bytes.
- An earlier version let one exception kill the worker thread (queue silently stalls). I fixed that and added a test; I caught it only because I wrote the failing-job test.
- `drain_and_stop` pushes a sentinel with a blocking `put`, so it can wait on a full bounded queue; acceptable here, would need care in production.
