import random

import pytest

from twophasetx import ABORT, COMMIT, Coordinator, CoordinatorCrash, Participant, Unreachable, transfer


def bank(**bal):
    bal = bal or {"alice": 100, "bob": 50, "fees": 0}
    ps = {n: Participant(n, b) for n, b in bal.items()}
    return Coordinator(ps), ps


def total(ps):
    return sum(p.balance for p in ps.values())


def test_all_yes_commits_everywhere_and_conserves_money():
    c, ps = bank()
    assert transfer(c, "t1", "alice", "bob", 30, "fees", 2) == COMMIT
    assert [ps[n].balance for n in ("alice", "bob", "fees")] == [68, 80, 2] and total(ps) == 150
    assert all(not p.locks for p in ps.values())


def test_one_no_vote_aborts_everyone():
    c, ps = bank()
    assert transfer(c, "t1", "alice", "bob", 500) == ABORT          # alice cannot cover it
    assert (ps["alice"].balance, ps["bob"].balance) == (100, 50)
    assert all(not p.locks for p in ps.values())


def test_prepare_writes_the_log_before_voting_yes():
    p = Participant("a", 10)
    assert p.prepare("t", -5) is True
    assert p.log == [("PREPARED", "t", -5)]
    assert p.prepare("t2", -1) is False and p.log == [("PREPARED", "t", -5)]   # a NO writes no promise


def test_prepare_is_a_lock_a_second_tx_on_the_same_account_votes_no():
    c, ps = bank()
    ps["alice"].prepare("held", -1)
    assert transfer(c, "t2", "alice", "bob", 5) == ABORT


def test_duplicate_prepare_commit_and_abort_are_idempotent():
    p = Participant("a", 10)
    assert p.prepare("t", 5) and p.prepare("t", 5)
    p.commit("t"); p.commit("t")
    assert p.balance == 15
    p.abort("t")                                                    # late/duplicate ABORT after commit does nothing
    assert p.balance == 15


def test_unreachable_participant_counts_as_no_vote_and_aborts():
    c, ps = bank()
    ps["bob"].crash()
    assert transfer(c, "t1", "alice", "bob", 10) == ABORT
    assert ps["alice"].balance == 100 and not ps["alice"].locks      # alice's reservation was released


def test_participant_crash_after_yes_recovers_the_commit_from_the_coordinator():
    c, ps = bank()
    c.log += [("BEGIN", "t1"), ("COMMIT", "t1")]
    ps["bob"].prepare("t1", 30); ps["alice"].prepare("t1", -30)
    ps["bob"].crash(); ps["alice"].commit("t1")
    assert ps["bob"].restart(c) == []
    assert ps["bob"].balance == 80 and total(ps) == 150


def test_participant_crash_after_yes_recovers_an_abort_by_presumed_abort():
    c, ps = bank()
    ps["bob"].prepare("t9", 30)                                      # coordinator never logged anything for t9
    ps["bob"].crash()
    assert ps["bob"].restart(c) == [] and ps["bob"].balance == 50 and not ps["bob"].locks


def test_crash_wipes_locks_but_the_log_remembers_the_promise():
    p = Participant("a", 10)
    p.prepare("t", 5)
    p.crash()
    assert p.locks == {} and p.log[0][0] == "PREPARED"


def test_BLOCKING_participant_stays_in_doubt_while_the_coordinator_is_down():
    c, ps = bank()
    with pytest.raises(CoordinatorCrash):
        c.run("t1", {"alice": -30, "bob": 30}, crash_after_decision=True)
    ps["bob"].crash()
    assert ps["bob"].restart(c) == ["t1"]                            # cannot decide alone
    assert ps["bob"].balance == 50 and ps["bob"].locks == {"t1": 30}
    c2 = Coordinator(ps)                                             # another payment to bob is refused while locked
    assert transfer(c2, "t2", "alice", "bob", 1) == ABORT
    c.restart()                                                      # coordinator returns, re-sends its logged COMMIT
    assert ps["bob"].restart(c) == [] and ps["bob"].balance == 80 and ps["alice"].balance == 70


def test_coordinator_crash_before_decision_means_presumed_abort_and_locks_get_released():
    c, ps = bank()
    with pytest.raises(CoordinatorCrash):
        c.run("t1", {"alice": -30, "bob": 30}, crash_after_votes=True)
    assert ps["alice"].locks and ps["bob"].locks                     # both voted YES and are waiting
    c.restart()
    assert c.decision("t1") == ABORT
    for p in ps.values():
        p.crash(); assert p.restart(c) == []
    assert (ps["alice"].balance, ps["bob"].balance) == (100, 50) and total(ps) == 150


def test_coordinator_restart_redelivers_a_logged_decision():
    c, ps = bank()
    with pytest.raises(CoordinatorCrash):
        c.run("t1", {"alice": -30, "bob": 30}, crash_after_decision=True)
    c.restart()
    assert (ps["alice"].balance, ps["bob"].balance) == (70, 80) and not ps["alice"].locks


def test_commit_phase_to_a_down_participant_is_retried_until_delivered():
    c, ps = bank()
    orig = ps["bob"].commit
    state = {"calls": 0}
    def flaky(tx):
        state["calls"] += 1
        if state["calls"] == 1:
            raise Unreachable("bob")
        orig(tx)
    ps["bob"].commit = flaky                                        # type: ignore[method-assign]
    assert transfer(c, "t1", "alice", "bob", 10) == COMMIT
    assert ps["alice"].balance == 90 and ps["bob"].balance == 50 and "t1" in c.pending      # bob not told yet
    c.retry_pending()
    assert ps["bob"].balance == 60 and "t1" not in c.pending


def test_decision_query_while_a_tx_is_running_is_undecided_not_abort():
    c, ps = bank()
    c.log.append(("BEGIN", "live")); c.pending["live"] = {"alice"}
    assert c.decision("live") is None
    c.up = False
    with pytest.raises(Unreachable):
        c.decision("live")


def test_input_validation():
    c, ps = bank()
    for bad in (0, -5, 1.5, True, "9"):
        with pytest.raises(ValueError):
            transfer(c, "t", "alice", "bob", bad)                    # type: ignore[arg-type]
    with pytest.raises(ValueError):
        transfer(c, "t", "alice", "alice", 5)
    with pytest.raises(ValueError):
        c.run("t", {"mallory": 5})
    transfer(c, "once", "alice", "bob", 1)
    with pytest.raises(ValueError):
        transfer(c, "once", "alice", "bob", 1)                       # tx ids are single-use
    assert not Participant("x", 5).prepare("t", 1.5)                 # type: ignore[arg-type]


def test_CHAOS_random_crashes_never_break_atomicity_or_conservation():
    rnd = random.Random(42)
    for round_ in range(300):
        c, ps = bank(a=100, b=100, c=100, d=0)
        names = list(ps)
        for i in range(8):
            if rnd.random() < 0.25:
                rnd.choice(list(ps.values())).crash()
            if not c.up and rnd.random() < 0.5:
                c.restart()
            src, dst = rnd.sample(names[:3], 2)
            try:
                transfer(c, f"r{round_}-{i}", src, dst, rnd.randint(1, 40), "d", rnd.randint(0, 2))
            except Unreachable:
                pass
            except CoordinatorCrash:
                pass
            if rnd.random() < 0.15 and c.up:
                c.crash()
        # heal everything: coordinator first, then participants ask it, then retries
        c.restart()
        for p in ps.values():
            p.crash(); assert p.restart(c) == []
        c.retry_pending()
        assert total(ps) == 300, f"money not conserved in round {round_}"
        assert all(p.balance >= 0 for p in ps.values())
        assert all(not p.locks for p in ps.values()), "a lock survived full recovery"
        for tx in {t for _, t in c.log}:                             # atomicity: all participants agree per tx
            outcomes = {("COMMITTED" if ("COMMITTED", tx, 0) in p.log else "ABORTED" if ("ABORTED", tx, 0) in p.log else None)
                        for p in ps.values() if any(t == tx for _, t, _ in p.log)}
            assert len(outcomes) <= 1, f"{tx} was both committed and aborted: {outcomes}"
