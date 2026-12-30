import threading
import time

import pytest

from backpressure import POLICIES, Pipeline, Stats, run_experiment


class Gate:
    """Work function that blocks until released, so tests control exactly what is queued."""
    def __init__(self):
        self.go = threading.Event()
        self.started = threading.Event()
        self.done: list = []

    def __call__(self, item):
        self.started.set()
        assert self.go.wait(10)
        self.done.append(item)


def test_rejects_unknown_policy_and_bad_capacity():
    with pytest.raises(ValueError):
        Pipeline("nope", 5, lambda x: None)
    with pytest.raises(ValueError):
        Pipeline("block", 0, lambda x: None)
    with pytest.raises(ValueError):
        Pipeline("shed", -1, lambda x: None)
    Pipeline("unbounded", 0, lambda x: None)          # capacity is ignored here


def test_shed_drops_when_full_and_counts_exactly():
    g = Gate()
    p = Pipeline("shed", 3, g).start()
    assert p.submit(0)
    assert g.started.wait(5)                          # worker holds item 0; queue is empty again
    results = [p.submit(i) for i in range(1, 8)]      # 3 fit, 4 are dropped
    assert results == [True] * 3 + [False] * 4
    assert p.stats.accepted == 4 and p.stats.dropped == 4 and p.stats.produced_attempts == 8
    g.go.set()
    p.drain_and_stop(5)
    assert g.done == [0, 1, 2, 3]                     # FIFO, dropped ones never ran
    assert p.stats.consumed == 4
    assert p.stats.accepted == p.stats.consumed       # accounting identity


def test_shed_never_blocks_the_producer():
    g = Gate()
    p = Pipeline("shed", 1, g).start()
    p.submit(0); g.started.wait(5); p.submit(1)
    t0 = time.monotonic()
    for i in range(1000):
        p.submit(i)
    assert time.monotonic() - t0 < 1.0
    g.go.set(); p.drain_and_stop(5)


def test_block_policy_makes_the_producer_wait_until_there_is_room():
    g = Gate()
    p = Pipeline("block", 1, g).start()
    p.submit(0); g.started.wait(5)
    p.submit(1)                                       # fills the queue
    returned = threading.Event()
    t = threading.Thread(target=lambda: (p.submit(2), returned.set()))
    t.start()
    assert not returned.wait(0.3)                     # still blocked
    g.go.set()
    assert returned.wait(5)
    t.join()
    p.drain_and_stop(5)
    assert g.done == [0, 1, 2]
    assert p.stats.dropped == 0
    assert p.stats.producer_blocked_s >= 0.25


def test_block_never_loses_items():
    p = Pipeline("block", 2, lambda x: time.sleep(0.001)).start()
    for i in range(50):
        assert p.submit(i) is True
    p.drain_and_stop(10)
    assert p.stats.consumed == 50 and p.stats.dropped == 0


def test_bounded_policies_never_exceed_capacity():
    for pol in ("block", "shed"):
        p = Pipeline(pol, 4, lambda x: time.sleep(0.002)).start()
        for i in range(60):
            p.submit(i)
        p.drain_and_stop(10)
        assert p.stats.max_depth <= 4, pol


def test_unbounded_depth_grows_past_any_bound():
    g = Gate()
    p = Pipeline("unbounded", 1, g).start()
    p.submit(0); g.started.wait(5)
    for i in range(1, 500):
        assert p.submit(i)
    assert p.depth() == 499 and p.stats.dropped == 0
    g.go.set(); p.drain_and_stop(10)
    assert p.stats.consumed == 500


def test_latency_is_measured_from_enqueue_with_an_injected_clock():
    now = [0.0]
    g = Gate()
    p = Pipeline("shed", 5, g, clock=lambda: now[0]).start()
    p.submit("a")
    g.started.wait(5)
    now[0] = 2.5
    g.go.set()
    p.drain_and_stop(5)
    assert p.stats.latencies == [2.5]
    assert p.stats.p50 == 2.5 and p.stats.p99 == 2.5


def test_stats_percentiles_and_empty():
    s = Stats("x")
    assert s.p50 == 0.0 and s.p99 == 0.0
    s.latencies = [float(i) for i in range(1, 101)]
    assert s.p50 == 50.5
    assert s.p99 == 100.0


def test_worker_survives_a_failing_job_and_counts_it():
    calls = []

    def work(x):
        calls.append(x)
        if x == 1:
            raise RuntimeError('boom')

    p = Pipeline('block', 5, work).start()
    for i in range(4):
        p.submit(i)
    p.drain_and_stop(5)
    assert calls == [0, 1, 2, 3]
    assert p.stats.consumed == 4 and p.stats.failed == 1


def test_drain_timeout_is_reported():
    g = Gate()
    p = Pipeline("block", 2, g).start()
    p.submit(0)
    with pytest.raises(TimeoutError):
        p.drain_and_stop(0.2)
    g.go.set()


def test_experiment_shows_the_tradeoffs():
    kw = dict(capacity=10, n=120, produce_interval=0.001, work_time=0.004)
    u, b, s = (run_experiment(p, **kw) for p in POLICIES)
    # nothing lost without shedding
    assert u["dropped"] == 0 and b["dropped"] == 0 and u["accepted"] == 120 and b["accepted"] == 120
    # shedding drops a lot at 4x overload and keeps depth bounded
    assert s["dropped"] > 30 and s["max_depth"] <= 10
    assert b["max_depth"] <= 10
    # unbounded builds a deep queue; its tail latency is far worse than the bounded ones
    assert u["max_depth"] > 40
    assert u["p99_ms"] > 2 * b["p99_ms"] and u["p99_ms"] > 2 * s["p99_ms"]
    # blocking slows the producer to the consumer's pace; the others finish producing at their own pace
    assert b["producer_finished_s"] > 2 * u["producer_finished_s"]
    assert b["blocked_s"] > 0.1
