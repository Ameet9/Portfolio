# PyEventBus — decorator-based pub/sub in one file

```python
bus = EventBus()

@bus.on("user.created", priority=10)
def welcome(p): ...

@bus.on("user.*")
async def audit(p): ...

bus.publish("user.created", {...})              # sync call site
await bus.publish_async("user.created", {...})  # async call site: coroutine handlers awaited concurrently
```

* `@bus.on` returns the **original function** (not a wrapper) so handlers stay directly callable and testable.
* Sync + async handlers detected with `inspect.iscoroutinefunction` (callable objects whose `__call__` is `async def` are *not* detected — documented limitation, untested).
* Wildcards: default `glob` mode uses `fnmatch` on the whole topic (`user.*` also matches `user.profile.updated`). `match_mode="segment"` gives AMQP-style `*` = one segment and `#` = zero or more trailing segments.
* Handlers run by `priority` (high first) then registration order. `once=True`, `subscribe()` returns an unsubscribe function, `off()`, `publish_batch()`.
* Error isolation: a raising handler is logged and stored in `bus.errors`; the rest still run. `CancelledError` is *not* swallowed.
* Sync `publish()` from inside a running loop **schedules** coroutine handlers (fire-and-forget; errors recorded when the task finishes); with no loop it runs them to completion via `asyncio.run`.

## Not Kafka
In-process, no persistence, no replay, no ordering guarantee across handlers that are async, no delivery to handlers that subscribe later, no back-pressure. Kafka/RabbitMQ add durability, consumer groups and acks; this is the Observer pattern with topic routing.

## Verification
20 pytest tests (ordering, wildcards in both modes, isolation, once + re-entrancy, async concurrency timing `2×50 ms handlers finish < 90 ms`, cancellation, error recording from scheduled tasks). 13 hand-made mutants; first run 2 survived (cancellation propagation, `off(pattern, fn)` filter) → added tests, all 13 caught. Not verified: thread-safety (not thread-safe), very large subscriber counts (matching is a linear scan per publish).
