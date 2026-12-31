import pytest

from queuescale import (Autoscaler, Controller, KubectlScaler, Policy, RedisListDepth, burst, raw_desired, simulate)

P = Policy(msgs_per_replica=100, min_replicas=1, max_replicas=10, tolerance=0.1, max_up_step=4, down_window_s=60)


# ---------------------------------------------------------------- policy + raw formula
def test_policy_validation():
    for bad in (dict(msgs_per_replica=0), dict(min_replicas=-1), dict(min_replicas=5, max_replicas=2), dict(max_replicas=0),
                dict(tolerance=1.0), dict(tolerance=-0.1), dict(max_up_step=0), dict(down_window_s=-1)):
        with pytest.raises(ValueError):
            Policy(**bad)


@pytest.mark.parametrize("depth,want", [(0, 1), (1, 1), (100, 1), (101, 2), (250, 3), (999, 10), (1000, 10), (50_000, 10)])
def test_raw_desired_is_ceil_clamped(depth, want):
    assert raw_desired(depth, P) == want


def test_raw_desired_rejects_negative_depth():
    with pytest.raises(ValueError):
        raw_desired(-1, P)


def test_min_zero_allows_scale_to_zero_recommendation():
    assert raw_desired(0, Policy(min_replicas=0, max_replicas=5)) == 0


# ---------------------------------------------------------------- autoscaler decisions
def test_scales_up_in_bounded_steps_toward_the_recommendation():
    a = Autoscaler(P)
    assert a.decide(900, current=1, now=0) == 5        # wants 9, step cap +4
    assert a.decide(900, current=5, now=5) == 9
    assert a.decide(900, current=9, now=10) == 9       # reached


def test_never_exceeds_max_or_goes_below_min():
    a = Autoscaler(P)
    assert a.decide(10**6, current=9, now=0) == 10
    assert a.decide(10**6, current=10, now=1) == 10
    b = Autoscaler(Policy(min_replicas=3, max_replicas=10, down_window_s=0))
    assert b.decide(0, current=8, now=0) == 3
    assert b.decide(0, current=3, now=1) == 3


def test_below_min_recovers_toward_min_in_steps():
    assert Autoscaler(Policy(min_replicas=3, max_replicas=10, max_up_step=2)).decide(0, current=0, now=0) == 2


def test_tolerance_band_prevents_flapping_on_noise():
    a = Autoscaler(P)
    for depth in (460, 520, 540, 450):                 # capacity 500 with 5 replicas: within +-10%
        assert a.decide(depth, current=5, now=0) == 5


def test_just_outside_tolerance_acts():
    a = Autoscaler(P)
    assert a.decide(560, current=5, now=0) == 6        # +12% > 10%


def test_scale_down_waits_for_the_stabilization_window():
    a = Autoscaler(P)
    assert a.decide(800, current=8, now=0) == 8        # busy: recommendation 8
    assert a.decide(0, current=8, now=30) == 8         # queue empty but the window still remembers 8
    assert a.decide(0, current=8, now=59) == 8
    assert a.decide(0, current=8, now=61) == 1         # old high recommendation left the window


def test_scale_down_goes_to_the_highest_recent_recommendation_not_the_lowest():
    a = Autoscaler(P)
    a.decide(500, current=5, now=0)                     # rec 5
    a.decide(100, current=5, now=10)                    # rec 1
    assert a.decide(100, current=5, now=20) == 5        # max in window = 5
    assert a.decide(300, current=5, now=75) == 3        # only the recs at t=20 (1) and t=75 (3) remain in the 60 s window -> 3


def test_a_recent_high_recommendation_blocks_scale_down_below_current():
    a = Autoscaler(P)
    assert a.decide(900, current=3, now=0) == 7          # wants 9, step-capped to 3+4
    assert a.decide(100, current=3, now=5) == 3          # quiet now, but the window still holds 9 -> do not shrink


def test_current_zero_with_work_scales_up():
    a = Autoscaler(Policy(min_replicas=0, max_replicas=5, tolerance=0.1, max_up_step=3))
    assert a.decide(250, current=0, now=0) == 3
    assert a.decide(0, current=0, now=1) == 0


def test_flapping_oscillation_input_causes_few_changes():
    a, cur, changes = Autoscaler(P), 5, 0
    for i in range(120):
        depth = 700 if i % 2 == 0 else 300                # alternating every tick
        new = a.decide(depth, cur, now=i * 5)
        changes += new != cur
        cur = new
    assert changes <= 4, changes


# ---------------------------------------------------------------- controller with fakes
class FakeQ:
    def __init__(self, d=0): self.d, self.fail = d, False
    def depth(self):
        if self.fail:
            raise ConnectionError("redis down")
        return self.d


class FakeScaler:
    def __init__(self, n=1): self.n, self.calls, self.fail = n, [], False
    def current(self): return self.n
    def scale_to(self, n):
        if self.fail:
            raise RuntimeError("api error")
        self.calls.append(n); self.n = n


def test_controller_acts_only_on_change():
    q, s, now = FakeQ(900), FakeScaler(1), [0.0]
    c = Controller(q, s, P, lambda: now[0])
    assert c.tick() == 5 and s.calls == [5]
    q.d = 500; now[0] = 5
    assert c.tick() == 5 and s.calls == [5]            # steady: no extra scale call


def test_controller_keeps_size_when_the_queue_is_unreachable():
    q, s, c = FakeQ(900), FakeScaler(4), None
    c = Controller(q, s, P, lambda: 0.0)
    q.fail = True
    assert c.tick() is None and s.calls == [] and s.n == 4 and c.errors == 1     # never "assume 0 and scale to the minimum"


def test_controller_survives_a_failing_scaler():
    q, s = FakeQ(900), FakeScaler(1)
    s.fail = True
    c = Controller(q, s, P, lambda: 0.0)
    assert c.tick() is None and c.errors == 1
    s.fail = False
    assert c.tick() == 5


def test_redis_list_depth_uses_llen():
    class R:
        def llen(self, k): return {"jobs": 42}.get(k, 0)
    assert RedisListDepth(R(), "jobs").depth() == 42 and RedisListDepth(R(), "nope").depth() == 0


# ---------------------------------------------------------------- kubectl scaler
def test_kubectl_command_is_an_argument_list_with_validated_names():
    s = KubectlScaler("worker", "prod")
    assert s.command(7) == ["kubectl", "scale", "deployment/worker", "--replicas=7", "-n", "prod"]
    for bad in ("Worker", "a b", "a;rm -rf /", "-n", "--all", "", "a" * 64, "x$(id)", "a\nb"):
        with pytest.raises(ValueError):
            KubectlScaler(bad)
        with pytest.raises(ValueError):
            KubectlScaler("ok", bad)
    for bad_n in (-1, 1.5, "3", True, None):
        with pytest.raises(ValueError):
            s.command(bad_n)  # type: ignore[arg-type]


def test_kubectl_dry_run_runs_nothing_but_records():
    ran = []
    s = KubectlScaler("worker", dry_run=True, run=lambda *a, **k: ran.append(a))
    s.scale_to(3)
    assert ran == [] and s.commands == [["kubectl", "scale", "deployment/worker", "--replicas=3", "-n", "default"]] and s.current() == 3


def test_kubectl_real_mode_calls_the_runner_without_a_shell():
    ran = []
    s = KubectlScaler("worker", dry_run=False, run=lambda cmd, **k: ran.append((cmd, k)))
    s.scale_to(2)
    cmd, kw = ran[0]
    assert isinstance(cmd, list) and "shell" not in kw and kw["check"] is True and kw["timeout"] == 30


def test_kubectl_failure_does_not_update_current():
    def boom(*a, **k): raise OSError("kubectl missing")
    s = KubectlScaler("worker", dry_run=False, run=boom)
    with pytest.raises(OSError):
        s.scale_to(4)
    assert s.current() == 1


# ---------------------------------------------------------------- simulation: the autoscaler vs static pools
ARR = burst(base=20, peak=400, start=60, end=180)
POL = Policy(msgs_per_replica=100, min_replicas=1, max_replicas=20, max_up_step=5, down_window_s=60)


def test_simulation_static_underprovisioned_never_recovers():
    r = simulate("s2", ARR, 600, 25, static=2)
    assert r.final_depth > 20_000 and r.max_wait_s > 600


def test_simulation_static_overprovisioned_has_no_backlog_but_pays_for_it():
    r = simulate("s20", ARR, 600, 25, static=20)
    assert r.max_depth == 0 and r.replica_seconds == 20 * 600


def test_simulation_autoscaler_drains_the_backlog_and_costs_much_less_than_peak_provisioning():
    r = simulate("auto", ARR, 600, 25, policy=POL)
    assert r.final_depth == 0
    assert r.replica_seconds < 0.4 * 20 * 600
    assert r.max_replicas > 10
    assert r.max_depth < simulate("s2", ARR, 600, 25, static=2).max_depth / 3


def test_simulation_startup_delay_makes_reactive_scaling_lag():
    fast = simulate("fast", ARR, 600, 25, policy=POL, startup_delay=0)
    slow = simulate("slow", ARR, 600, 25, policy=POL, startup_delay=40)
    assert slow.max_depth > fast.max_depth


def test_simulation_scales_back_down_after_the_burst():
    r = simulate("auto", ARR, 900, 25, policy=POL)
    # replica-seconds over 900 s stays close to the cost of the burst region, so the pool did shrink
    assert r.replica_seconds < 0.5 * 20 * 900


def test_zero_replicas_with_a_backlog_exactly_at_the_target_still_scales_up():
    # the tolerance band must not trap a pool at 0: depth 100 / (max(1,0)*100) looks "on target" but nobody is working
    a = Autoscaler(Policy(msgs_per_replica=100, min_replicas=0, max_replicas=5))
    assert a.decide(100, current=0, now=0) == 1
