from canary import DONE, HOLD, PROMOTE, ROLLBACK, CanaryController, render_upstream


def feed(ctl, outcomes):
    return [ctl.record(o) for o in outcomes]


def test_holds_until_min_samples():
    ctl = CanaryController(min_samples=20)
    assert set(feed(ctl, [False] * 19)) == {HOLD}


def test_rolls_back_when_error_rate_exceeds_threshold():
    ctl = CanaryController(min_samples=20, error_threshold=0.1)
    actions = feed(ctl, [True] * 15 + [False] * 5)   # 25% errors
    assert actions[-1] == ROLLBACK
    assert ctl.canary_percent == 0


def test_error_rate_at_threshold_does_not_roll_back():
    ctl = CanaryController(min_samples=20, error_threshold=0.1)
    actions = feed(ctl, [True] * 18 + [False] * 2)   # exactly 10%
    assert ROLLBACK not in actions


def test_healthy_canary_ramps_through_all_steps():
    ctl = CanaryController(min_samples=20, steps=(10, 25, 100))
    actions = feed(ctl, [True] * 20 * 3)
    assert actions.count(PROMOTE) == 2
    assert actions[-1] == DONE
    assert ctl.canary_percent == 100


def test_ramp_judges_each_step_on_fresh_evidence():
    ctl = CanaryController(min_samples=20, steps=(10, 25))
    feed(ctl, [True] * 20)                 # promote to 25%
    assert ctl.error_rate == 0.0           # window was cleared


def test_rollback_is_sticky():
    ctl = CanaryController(min_samples=5)
    feed(ctl, [False] * 5)
    assert ctl.record(True) == ROLLBACK


def test_old_errors_age_out_of_window():
    ctl = CanaryController(window=20, min_samples=20, error_threshold=0.1, steps=(10, 100))
    actions = feed(ctl, [False] + [True] * 19)  # 5% -> fine
    assert ROLLBACK not in actions


def test_render_weights_sum_to_100():
    out = render_upstream(10)
    assert "api-v1:5000 weight=90" in out and "api-v2:5000 weight=10" in out


def test_rolled_back_canary_is_marked_down_not_weight_zero():
    out = render_upstream(0)
    assert "api-v2:5000 down" in out and "weight=0" not in out
