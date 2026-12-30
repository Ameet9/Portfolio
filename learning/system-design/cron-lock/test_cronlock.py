import threading
import time
import uuid

import pytest

from cronlock import CronLock, simulate


def key():
    return f"cronlock:test:{uuid.uuid4().hex}"


# ---------------------------------------------------------------- the lock primitive
def test_only_one_of_two_acquires_and_ttl_is_set(make_client):
    c, k = make_client(), key()
    a, b = CronLock(c, k, 5), CronLock(c, k, 5)
    assert a.acquire() is True
    assert b.acquire() is False
    assert 0 < c.pttl(k) <= 5000
    assert c.get(k).decode() == a.token and a.token != b.token


def test_bad_ttl_rejected(make_client):
    for bad in (0, -1):
        with pytest.raises(ValueError):
            CronLock(make_client(), key(), bad)


def test_release_semantics(make_client):
    c, k = make_client(), key()
    a = CronLock(c, k, 5)
    assert a.release() is False                       # never acquired
    assert a.acquire() and a.release() is True
    assert c.exists(k) == 0
    assert a.release() is False                       # already released
    assert CronLock(c, k, 5).acquire() is True        # free again


def test_lock_expires_by_itself_if_the_holder_vanishes(make_client):
    c, k = make_client(), key()
    CronLock(c, k, 0.15).acquire()                    # "crashed" holder: never released
    assert CronLock(c, k, 5).acquire() is False
    time.sleep(0.3)
    assert CronLock(c, k, 5).acquire() is True        # self-healed


def test_safe_release_does_not_delete_someone_elses_lock(make_client):
    c, k = make_client(), key()
    a = CronLock(c, k, 0.15)
    assert a.acquire()
    time.sleep(0.3)                                   # A is slow; its lock expires
    b = CronLock(c, k, 5)
    assert b.acquire()                                # B legitimately takes over
    assert a.release() is False                       # A finishes late: must NOT touch B's lock
    assert c.get(k).decode() == b.token
    assert CronLock(c, k, 5).acquire() is False       # B still protected
    assert b.release() is True


def test_naive_del_release_reintroduces_the_bug(make_client):
    c, k = make_client(), key()
    a = CronLock(c, k, 0.15)
    a.acquire()
    time.sleep(0.3)
    b = CronLock(c, k, 5)
    assert b.acquire()
    a.naive_release()                                 # plain DEL: kills B's live lock
    assert CronLock(c, k, 5).acquire() is True        # a third replica now ALSO "holds" the lock while B is mid-job


def test_atomic_acquire_under_a_thundering_herd(make_client):
    for _ in range(15):
        k = key()
        wins, barrier = [], threading.Barrier(20)

        def go():
            c = make_client()
            barrier.wait()
            if CronLock(c, k, 5).acquire():
                wins.append(1)
        ts = [threading.Thread(target=go) for _ in range(20)]
        [t.start() for t in ts]; [t.join(10) for t in ts]
        assert len(wins) == 1


# ---------------------------------------------------------------- the simulation: 3 replicas, many cycles
def test_without_a_lock_every_replica_runs_every_cycle(make_client):
    r = simulate(make_client, "none", replicas=3, cycles=5, key=key())
    assert r.per_cycle() == [3, 3, 3, 3, 3]


def test_with_a_lock_exactly_one_run_per_cycle_never_zero_never_two(make_client):
    r = simulate(make_client, "lock_ttl_only", replicas=3, cycles=8, key=key())
    assert r.per_cycle() == [1] * 8
    assert sum(r.skipped.values()) == 16               # the other two replicas skipped each cycle


def test_ttl_only_lock_is_safe_against_timer_jitter(make_client):
    r = simulate(make_client, "lock_ttl_only", replicas=3, cycles=6, jitter=0.15, key=key())
    assert r.per_cycle() == [1] * 6


def test_releasing_right_after_the_job_lets_a_late_replica_run_it_again(make_client):
    # replicas' timers differ by up to 150 ms but the job takes 50 ms: the lock is already free when a laggard fires.
    r = simulate(make_client, "lock_release", replicas=3, cycles=5, jitter=0.15, job_time=0.03, key=key())
    assert max(r.per_cycle()) >= 2, r.per_cycle()
    assert min(r.per_cycle()) >= 1


def test_lock_release_is_fine_when_timers_are_tight(make_client):
    r = simulate(make_client, "lock_release", replicas=3, cycles=5, jitter=0.0, job_time=0.05, key=key())
    assert r.per_cycle() == [1] * 5


def test_per_window_key_is_idempotent_even_with_jitter_and_release_free(make_client):
    r = simulate(make_client, "window_key", replicas=3, cycles=6, jitter=0.15, job_time=0.03, key=key())
    assert r.per_cycle() == [1] * 6


def test_a_lock_without_a_useful_expiry_gets_stuck_forever(make_client):
    r = simulate(make_client, "lock_ttl_only", replicas=3, cycles=4, ttl=1000, key=key())
    assert r.per_cycle() == [1, 0, 0, 0]               # the "never expires" lock blocks every later cycle


def test_crashed_holder_does_not_block_later_cycles(make_client):
    crash = lambda name, cycle: cycle == 1 and name == "r0"
    r = simulate(make_client, "lock_release", replicas=1, cycles=5, ttl=0.3, crash=crash, key=key())
    assert r.per_cycle() == [1, 1, 1, 1, 1]            # cycle 1's holder died without releasing; the TTL freed it for cycle 2


def test_crash_mid_cycle_loses_that_cycles_job_for_everyone_else(make_client):
    # honest limitation: at-most-once. Other replicas saw the lock held, skipped, and nobody retried cycle 1.
    first = {}

    def crash(name, cycle):
        if cycle == 1 and "x" not in first:
            first["x"] = name
            return True
        return False
    r = simulate(make_client, "lock_release", replicas=3, cycles=4, crash=crash, key=key())
    assert r.per_cycle()[0] == 1 and r.per_cycle()[1] == 1 and r.per_cycle()[2:] == [1, 1]
    assert sum(1 for run in r.runs if run.cycle == 1) == 1     # exactly one (the crashed) run; the job did NOT complete for that cycle


def test_a_job_longer_than_the_ttl_can_overlap_with_the_next_holder(make_client):
    # TTL 0.3 s, job 0.7 s, period 0.4 s: the lock expires while r? is still working -> another replica starts the same job.
    r = simulate(make_client, "lock_release", replicas=3, cycles=3, period=0.4, ttl=0.3, job_time=0.7, key=key())
    runs = sorted(r.runs, key=lambda x: x.start)
    overlaps = [(a, b) for a, b in zip(runs, runs[1:]) if b.start < a.end]
    assert overlaps, "expected overlapping executions when the job outlives the lock"


def test_unknown_strategy(make_client):
    with pytest.raises(ValueError):
        simulate(make_client, "magic")


def test_window_key_uses_the_nominal_slot_so_big_jitter_cannot_split_a_window(make_client):
    # jitter is 3/4 of the period: if each replica derived the window from its own jittered clock, windows would disagree.
    for _ in range(2):
        r = simulate(make_client, "window_key", replicas=3, cycles=5, period=0.4, jitter=0.3, job_time=0.02, key=key())
        assert r.per_cycle() == [1] * 5
