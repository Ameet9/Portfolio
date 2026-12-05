import pytest

from twopc import Coordinator, CoordinatorCrash, Decision, Participant, State, TransactionLog


def quiet() -> Coordinator:
    return Coordinator(out=lambda _m: None)


def test_all_yes_commits_everyone():
    ps = [Participant("a"), Participant("b")]
    assert quiet().run_transaction(ps) is Decision.COMMIT
    assert all(p.state is State.COMMITTED and not p.holding_lock for p in ps)


def test_one_no_aborts_everyone():
    ps = [Participant("a"), Participant("b", will_fail_on_prepare=True), Participant("c")]
    assert quiet().run_transaction(ps) is Decision.ABORT
    assert all(p.state is State.ABORTED and not p.holding_lock for p in ps)


def test_commit_crash_leaves_participant_blocked():
    ps = [Participant("a"), Participant("b", will_crash_on_commit=True)]
    assert quiet().run_transaction(ps) is Decision.COMMIT
    assert ps[0].state is State.COMMITTED
    assert ps[1].state is State.PREPARED and ps[1].is_blocked


def test_coordinator_crash_leaves_all_prepared():
    ps = [Participant("a"), Participant("b")]
    with pytest.raises(CoordinatorCrash):
        quiet().run_transaction(ps, crash_before_decision=True)
    assert all(p.is_blocked for p in ps)


def test_recovery_without_decision_presumes_abort():
    c = quiet()
    ps = [Participant("a"), Participant("b")]
    with pytest.raises(CoordinatorCrash):
        c.run_transaction(ps, crash_before_decision=True)
    assert c.recover("tx-1", ps) is Decision.ABORT
    assert all(p.state is State.ABORTED for p in ps)


def test_recovery_redelivers_logged_commit():
    log = TransactionLog()
    log.append("tx-1", "BEGIN")
    log.append("tx-1", "COMMIT")
    ps = [Participant("a")]
    ps[0].prepare()
    assert Coordinator(log, out=lambda _m: None).recover("tx-1", ps) is Decision.COMMIT
    assert ps[0].state is State.COMMITTED


def test_decision_is_logged_before_phase_two(tmp_path):
    log = TransactionLog(path=tmp_path / "wal.jsonl")
    quiet_c = Coordinator(log, out=lambda _m: None)
    quiet_c.run_transaction([Participant("a")])
    assert [e["event"] for e in log.entries] == ["BEGIN", "COMMIT"]
    assert (tmp_path / "wal.jsonl").read_text().count("\n") == 2
