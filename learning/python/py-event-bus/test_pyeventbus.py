import asyncio
import pytest
from pyeventbus import EventBus


def test_decorator_registers_and_returns_original_function():
    bus = EventBus(); seen = []

    @bus.on("a")
    def h(p): seen.append(p)
    assert h.__name__ == "h"                       # decorator did not wrap it
    assert bus.publish("a", 1) == 1 and seen == [1]
    h(5); assert seen == [1, 5]                    # still directly callable


def test_publish_with_no_subscribers_is_zero_and_silent():
    assert EventBus().publish("nobody.listens") == 0


def test_exact_topics_do_not_leak():
    bus = EventBus(); seen = []
    bus.subscribe("user.created", lambda p: seen.append("c"))
    bus.publish("user.deleted"); bus.publish("user.created.extra")
    assert seen == []


def test_glob_wildcards():
    bus = EventBus(); seen = []
    bus.subscribe("user.*", lambda p: seen.append(("star", p)))
    bus.subscribe("*", lambda p: seen.append(("all", p)))
    bus.publish("user.created", 1); bus.publish("order.paid", 2); bus.publish("user.profile.updated", 3)
    assert seen == [("star", 1), ("all", 1), ("all", 2), ("star", 3), ("all", 3)]
    assert ("star", 2) not in seen and ("star", 3) in seen      # glob '*' crosses dots (documented)


def test_segment_mode_star_is_one_segment_and_hash_is_rest():
    bus = EventBus(match_mode="segment"); seen = []
    bus.subscribe("user.*", lambda p: seen.append("one"))
    bus.subscribe("user.#", lambda p: seen.append("rest"))
    bus.publish("user.created"); assert seen == ["one", "rest"]
    seen.clear(); bus.publish("user.profile.updated"); assert seen == ["rest"]
    seen.clear(); bus.publish("user"); assert seen == ["rest"]          # '#' = zero or more
    seen.clear(); bus.publish("order.x"); assert seen == []


def test_priority_then_registration_order():
    bus = EventBus(); order = []
    bus.subscribe("e", lambda p: order.append("low"), priority=-1)
    bus.subscribe("e", lambda p: order.append("first"))
    bus.subscribe("e", lambda p: order.append("second"))
    bus.subscribe("e", lambda p: order.append("high"), priority=10)
    bus.publish("e"); assert order == ["high", "first", "second", "low"]


def test_failing_handler_is_isolated_and_recorded():
    bus = EventBus(); seen = []

    def bad(p): raise RuntimeError("boom")
    bus.subscribe("e", bad); bus.subscribe("e", lambda p: seen.append(p))
    assert bus.publish("e", 7) == 2 and seen == [7]
    assert len(bus.errors) == 1 and bus.errors[0].handler.endswith("bad") and isinstance(bus.errors[0].error, RuntimeError)
    assert bus.errors[0].topic == "e"


def test_unsubscribe_and_off():
    bus = EventBus(); seen = []
    un = bus.subscribe("e", lambda p: seen.append(1))
    f = lambda p: seen.append(2)
    bus.subscribe("e", f)
    un(); un()                                       # idempotent
    bus.publish("e"); assert seen == [2]
    assert bus.off("e", f) == 1 and bus.publish("e") == 0
    bus.subscribe("x", f); bus.subscribe("x", f); assert bus.off("x") == 2


def test_once_fires_a_single_time_even_with_reentrant_publish():
    bus = EventBus(); n = []

    def h(p):
        n.append(1); bus.publish("e")                # re-entrant publish must not run it again
    bus.subscribe("e", h, once=True)
    bus.publish("e"); bus.publish("e"); assert n == [1]


def test_blank_pattern_rejected_and_bad_mode_rejected():
    with pytest.raises(ValueError): EventBus().subscribe("", print)
    with pytest.raises(ValueError): EventBus().on("")
    with pytest.raises(ValueError): EventBus(match_mode="regex")


def test_publish_batch_counts_invocations_in_order():
    bus = EventBus(); seen = []
    bus.subscribe("a", lambda p: seen.append(("a", p))); bus.subscribe("*", lambda p: seen.append(("*", p)))
    assert bus.publish_batch([("a", 1), ("b", 2)]) == 3
    assert [s for s in seen if s[0] == "a"] == [("a", 1)] and seen[-1] == ("*", 2)


# ------------------------------------------------------------ async
def test_sync_publish_runs_coroutine_handler_when_no_loop_is_running():
    bus = EventBus(); seen = []

    @bus.on("e")
    async def h(p):
        await asyncio.sleep(0); seen.append(p)
    bus.publish("e", 1); assert seen == [1]


def test_sync_publish_inside_a_running_loop_schedules_coroutines():
    bus = EventBus(); seen = []

    @bus.on("e")
    async def h(p):
        await asyncio.sleep(0); seen.append(p)

    async def main():
        bus.publish("e", 1)
        assert seen == []                            # scheduled, not yet run
        await asyncio.sleep(0.01)
        assert seen == [1]
    asyncio.run(main())


def test_coroutine_error_from_scheduled_task_is_recorded():
    bus = EventBus()

    @bus.on("e")
    async def bad(p): raise ValueError("x")

    async def main():
        bus.publish("e"); await asyncio.sleep(0.01)
    asyncio.run(main())
    assert len(bus.errors) == 1 and isinstance(bus.errors[0].error, ValueError)


def test_publish_async_awaits_concurrently_and_isolates_errors():
    bus = EventBus(); done = []

    @bus.on("e")
    async def slow1(p): await asyncio.sleep(0.05); done.append("1")

    @bus.on("e")
    async def slow2(p): await asyncio.sleep(0.05); done.append("2")

    @bus.on("e")
    async def bad(p): raise KeyError("k")

    @bus.on("e")
    def sync_ok(p): done.append("s")

    async def main():
        t = asyncio.get_running_loop().time()
        n = await bus.publish_async("e")
        return n, asyncio.get_running_loop().time() - t
    n, dt = asyncio.run(main())
    assert n == 4 and sorted(done) == ["1", "2", "s"] and dt < 0.09      # 2 x 50ms ran concurrently, not 100ms
    assert [type(e.error) for e in bus.errors] == [KeyError]


def test_publish_async_propagates_cancellation():
    bus = EventBus()

    @bus.on("e")
    async def h(p): await asyncio.sleep(10)

    async def main():
        t = asyncio.create_task(bus.publish_async("e")); await asyncio.sleep(0.01); t.cancel()
        with pytest.raises(asyncio.CancelledError):
            await t
    asyncio.run(main())
    assert bus.errors == []


def test_sync_handler_error_in_publish_async_is_recorded():
    bus = EventBus()
    bus.subscribe("e", lambda p: 1 / 0)
    asyncio.run(bus.publish_async("e"))
    assert isinstance(bus.errors[0].error, ZeroDivisionError)


def test_callable_objects_work_as_handlers():
    class C:
        def __init__(self): self.n = 0
        def __call__(self, p): self.n += 1
    bus = EventBus(); c = C(); bus.subscribe("e", c); bus.publish("e"); assert c.n == 1


def test_off_with_function_removes_only_that_function():
    bus = EventBus(); seen = []
    f = lambda p: seen.append("f"); g = lambda p: seen.append("g")
    bus.subscribe("e", f); bus.subscribe("e", g)
    assert bus.off("e", f) == 1
    bus.publish("e"); assert seen == ["g"]


def test_handler_raising_cancelled_error_propagates_from_publish_async():
    bus = EventBus()

    @bus.on("e")
    async def h(p): raise asyncio.CancelledError()
    with pytest.raises(asyncio.CancelledError):
        asyncio.run(bus.publish_async("e"))
