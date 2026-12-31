import httpx
import pytest

from app import create_app
from slo import (BurnRule, DEFAULT_RULES, HOUR, Request, RequestLog, budget_remaining, burn_rate, error_budget, evaluate,
                 is_good, synthetic_traffic)


def uniform(n_per_sec, start, end, bad_every=0, bad_status=500):
    """Deterministic traffic: n_per_sec requests each second, every `bad_every`-th one is a 500."""
    out, i = [], 0
    for s in range(int(start), int(end)):
        for k in range(n_per_sec):
            i += 1
            bad = bad_every and i % bad_every == 0
            out.append(Request(s + k / n_per_sec, 50.0, bad_status if bad else 200))
    return out


def test_good_event_definition_needs_both_success_and_speed():
    assert is_good(Request(0, 199.9, 200), 200)
    assert not is_good(Request(0, 200.0, 200), 200)      # exactly at the threshold is too slow
    assert not is_good(Request(0, 10, 500), 200)
    assert is_good(Request(0, 10, 499), 200)             # a 4xx is the client's problem, not an availability failure


def test_counts_use_half_open_windows():
    log = RequestLog([Request(10, 1, 200), Request(20, 1, 500), Request(30, 1, 200)])
    assert log.counts(10, 30) == (1, 2)      # 30 excluded
    assert log.counts(0, 10) == (0, 0)
    assert log.counts(20, 21) == (1, 1)
    assert log.sli(10, 30) == 0.5 and log.sli(100, 200) is None


def test_log_sorts_unordered_input_and_slow_requests_count_as_bad():
    log = RequestLog([Request(5, 900, 200), Request(1, 10, 200)], latency_threshold_ms=200)
    assert [r.ts for r in log.requests] == [1, 5]
    assert log.counts(0, 10) == (1, 2)


def test_error_budget_arithmetic_and_validation():
    assert error_budget(0.999) == pytest.approx(0.001)
    for bad in (0, 1, -0.1, 1.5):
        with pytest.raises(ValueError):
            error_budget(bad)


def test_burn_rate_is_error_rate_over_allowed_rate():
    log = RequestLog(uniform(10, 0, 100, bad_every=100))  # 1% errors
    assert burn_rate(log, 0.99, 100, 100) == pytest.approx(1.0)    # exactly the allowed rate
    assert burn_rate(log, 0.999, 100, 100) == pytest.approx(10.0)  # 10x too fast for a 99.9% SLO
    assert burn_rate(log, 0.999, 100, 50) == pytest.approx(10.0)


def test_no_traffic_burns_nothing_and_bad_window_rejected():
    log = RequestLog([])
    assert burn_rate(log, 0.999, 100, 10) == 0.0
    with pytest.raises(ValueError):
        burn_rate(log, 0.999, 100, 0)


def test_budget_remaining():
    log = RequestLog(uniform(10, 0, 1000, bad_every=2000))  # 0.05% errors against a 0.1% budget
    assert budget_remaining(log, 0.999, 1000, 1000) == pytest.approx(0.5, abs=0.01)
    exhausted = RequestLog(uniform(10, 0, 1000, bad_every=500))  # 0.2% errors
    assert budget_remaining(exhausted, 0.999, 1000, 1000) < 0
    assert budget_remaining(RequestLog([]), 0.999, 1000, 1000) == 1.0


def test_rule_validation_short_window_must_be_shorter():
    with pytest.raises(ValueError):
        evaluate(RequestLog([]), 0.999, 100, (BurnRule("bad", 60, 60, 1, "page"),))


def two_hour_incident(err_rate, patch_end):
    # 20 req/s for 8 hours; incident from t = 6h until patch_end
    pat = (6 * HOUR, patch_end, err_rate)
    return RequestLog(synthetic_traffic(160_000, 8 * HOUR, seed=1, base_error_rate=0.0, slow_rate=0.0, bad_patch=pat))


def test_alert_fires_during_a_big_incident_and_clears_after_it_ends():
    log = two_hour_incident(0.5, 6.5 * HOUR)  # 50% errors for 30 minutes
    during = {s.rule.name: s for s in evaluate(log, 0.999, 6.4 * HOUR)}
    assert during["fast-burn"].firing and during["fast-burn"].long_burn > 14.4 and during["fast-burn"].short_burn > 14.4
    after = {s.rule.name: s for s in evaluate(log, 0.999, 7.2 * HOUR)}
    assert not after["fast-burn"].firing           # the 5-minute window recovered, so the page clears
    assert after["fast-burn"].short_burn == 0.0


def test_short_spike_alone_does_not_page():
    # 30 s of 100% errors = 0.83% of the hour (burn ~8x < 14.4): the short window is hot but the long (1h) window is not
    log = RequestLog(synthetic_traffic(160_000, 8 * HOUR, seed=2, base_error_rate=0.0, slow_rate=0.0, bad_patch=(6 * HOUR, 6 * HOUR + 30, 1.0)))
    s = {x.rule.name: x for x in evaluate(log, 0.999, 6 * HOUR + 40)}["fast-burn"]
    assert s.short_burn > 14.4 and s.long_burn < 14.4 and not s.firing


def test_three_minutes_of_total_failure_does_page():
    log = RequestLog(synthetic_traffic(160_000, 8 * HOUR, seed=2, base_error_rate=0.0, slow_rate=0.0, bad_patch=(6 * HOUR, 6 * HOUR + 180, 1.0)))
    s = {x.rule.name: x for x in evaluate(log, 0.999, 6 * HOUR + 190)}["fast-burn"]
    assert 30 < s.long_burn < 70 and s.firing  # 3/60 of the hour at 100% errors = ~50x the sustainable rate


def test_old_incident_alone_does_not_page():
    # long window still hot (1h) but the problem stopped: short window is clean
    log = two_hour_incident(1.0, 6 * HOUR + 600)
    s = {x.rule.name: x for x in evaluate(log, 0.999, 6 * HOUR + 700 + 300)}["fast-burn"]
    assert s.long_burn > 14.4 and s.short_burn == 0.0 and not s.firing


def test_slow_leak_pages_nobody_and_is_visible_in_the_long_windows_only():
    # 0.2% errors for 8 h against a 0.1% budget: burning at 2x. Not an emergency (no page), but it is spending budget.
    leaky = RequestLog(synthetic_traffic(160_000, 8 * HOUR, seed=3, base_error_rate=0.002, slow_rate=0.0))
    states = {s.rule.name: s for s in evaluate(leaky, 0.999, 8 * HOUR)}
    assert not states["fast-burn"].firing and not states["slow-burn"].firing
    assert 1.4 < states["fast-burn"].long_burn < 2.6
    assert states["leak"].long_burn > 1.0 and states["leak"].short_burn > 1.0  # 2x > the 1.0 ticket threshold: it fires
    assert states["leak"].firing and states["leak"].rule.severity == "ticket"


def test_thresholds_match_the_sre_workbook_defaults():
    assert [(r.long_window / HOUR, r.short_window / HOUR, r.threshold, r.severity) for r in DEFAULT_RULES] == [
        (1, 5 / 60, 14.4, "page"), (6, 0.5, 6.0, "page"), (72, 6, 1.0, "ticket")]


def test_synthetic_traffic_is_deterministic_and_validated():
    a = synthetic_traffic(100, 1000, seed=5)
    assert a == synthetic_traffic(100, 1000, seed=5) and a != synthetic_traffic(100, 1000, seed=6)
    assert len(a) == 100 and all(0 <= r.ts < 1000 for r in a)
    for bad in ((-1, 10), (10, 0)):
        with pytest.raises(ValueError):
            synthetic_traffic(*bad)


async def test_http_status_before_during_and_after_an_incident():
    log = two_hour_incident(0.5, 6.5 * HOUR)
    app = create_app(log, 0.999)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        before = (await c.get("/slo-status", params={"at": 5.9 * HOUR})).json()
        during = (await c.get("/slo-status", params={"at": 6.4 * HOUR})).json()
        after = (await c.get("/slo-status", params={"at": 7.5 * HOUR})).json()
        assert before["page"] is False and during["page"] is True and after["page"] is False
        assert during["alerts"][0]["name"] == "fast-burn" and during["alerts"][0]["firing"] is True
        assert during["budget_remaining"] < before["budget_remaining"]
        assert (await c.get("/slo-status", params={"at": -5})).status_code == 400


async def test_http_default_time_comes_from_the_injected_clock():
    log = RequestLog(uniform(10, 0, 100))
    app = create_app(log, 0.99, clock=lambda: 100.0)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        assert (await c.get("/slo-status")).json()["sli_30d"] == 1.0


def test_app_rejects_an_invalid_slo_at_startup():
    with pytest.raises(ValueError):
        create_app(RequestLog([]), slo=1.0)


def test_threshold_boundary_is_strict():
    # SLO 0.75 -> budget 0.25 (exactly representable); 50% errors -> burn exactly 2.0
    rule = BurnRule("edge", 100.0, 10.0, 2.0, "page")
    exact = RequestLog(uniform(100, 0, 100, bad_every=2))
    st = evaluate(exact, 0.75, 100.0, (rule,))[0]
    assert (st.long_burn, st.short_burn) == (2.0, 2.0) and not st.firing   # equal to the threshold must NOT fire
    above = RequestLog(uniform(100, 0, 100, bad_every=1))                  # 100% errors -> burn 4.0
    assert evaluate(above, 0.75, 100.0, (rule,))[0].firing


async def test_http_reports_the_30_day_sli_not_a_shorter_period():
    day = 24 * 3600.0
    old_bad = [Request(i * 1000.0, 10, 500) for i in range(0, 100)]            # all failures in the first ~1.15 days
    recent_ok = [Request(day * 2 + i * 1000.0, 10, 200) for i in range(0, 4000)]  # healthy traffic for ~46 days after
    app = create_app(RequestLog(old_bad + recent_ok), 0.999)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        within_30d = (await c.get("/slo-status", params={"at": 20 * day})).json()   # window starts at t<0: contains the failures
        later = (await c.get("/slo-status", params={"at": 40 * day})).json()        # failures are > 30 d old: out of the window
    assert within_30d["sli_30d"] < 1.0
    assert later["sli_30d"] == 1.0
