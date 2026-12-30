import random
import pytest
from raftlite import Cluster, LEADER, FOLLOWER, Msg


def elected(seed=1, n=5, **kw):
    c = Cluster(n, seed=seed, **kw)
    assert c.run_until(lambda: c.leader() is not None)
    return c


def assert_safety(c):
    # Election safety: at most one leader per term, ever.
    assert all(len(v) == 1 for v in c.leaders_by_term.values()), c.leaders_by_term
    # State machine safety: applied sequences are prefixes of one another.
    seqs = sorted((n.applied for n in c.nodes.values()), key=len)
    for a, b in zip(seqs, seqs[1:]):
        assert b[:len(a)] == a, (a, b)
    # Log matching: same (index, term) => identical prefix.
    for a in c.nodes.values():
        for b in c.nodes.values():
            for i in range(min(len(a.log), len(b.log)), 0, -1):
                if a.log[i - 1][0] == b.log[i - 1][0]:
                    assert a.log[:i] == b.log[:i]
                    break


@pytest.mark.parametrize("seed", range(1, 21))
def test_a_single_leader_emerges_for_many_seeds(seed):
    c = elected(seed)
    c.step(500)
    assert sum(1 for n in c.nodes.values() if n.state == LEADER) == 1
    assert_safety(c)


def test_commands_replicate_and_apply_in_order_on_every_node():
    c = elected()
    for i in range(10):
        c.submit(f"c{i}")
    assert c.run_until(lambda: c.committed_everywhere(10))
    c.step(100)
    assert all(n.applied == [f"c{i}" for i in range(10)] for n in c.nodes.values())


def test_follower_rejects_proposals():
    c = elected()
    f = next(n for n in c.nodes.values() if n.state == FOLLOWER)
    assert f.propose("x", c.now) is None


def test_leader_crash_triggers_new_election_with_higher_term_and_committed_data_survives():
    c = elected(3)
    old = c.leader()
    for i in range(5):
        c.submit(i)
    assert c.run_until(lambda: c.committed_everywhere(5))
    c.crash(old.id)
    assert c.run_until(lambda: c.leader() is not None and c.leader().id != old.id)
    new = c.leader()
    assert new.term > old.term
    assert [e[1] for e in new.log[:5]] == [0, 1, 2, 3, 4]              # leader completeness
    c.submit("after")
    assert c.run_until(lambda: c.committed_everywhere(6))
    assert_safety(c)


def test_restarted_old_leader_steps_down_and_catches_up():
    c = elected(4)
    old = c.leader()
    c.submit("a"); c.run_until(lambda: c.committed_everywhere(1))
    c.crash(old.id)
    c.run_until(lambda: c.leader() is not None and c.leader().id != old.id)
    c.submit("b"); c.submit("c")
    c.run_until(lambda: c.committed_everywhere(3))
    c.restart(old.id)
    assert c.run_until(lambda: c.nodes[old.id].commit_index >= 3)
    assert c.nodes[old.id].state == FOLLOWER
    assert c.nodes[old.id].applied == ["a", "b", "c"]
    assert_safety(c)


def test_minority_partition_cannot_commit_and_majority_side_keeps_working():
    c = elected(5)
    old = c.leader()
    others = [i for i in c.nodes if i != old.id]
    minority, majority = {old.id, others[0]}, set(others[1:])
    c.net.partition(minority, majority)
    idx = old.propose("lost?", c.now)
    c.step(1500)
    assert old.commit_index < idx                                          # no quorum -> never committed
    new = max((c.nodes[i] for i in majority if c.nodes[i].state == LEADER), key=lambda n: n.term)
    new.propose("kept", c.now)
    c.step(300)
    assert any(e[1] == "kept" for e in new.log) and new.commit_index >= 1
    c.net.heal()
    c.step(1000)
    assert all("lost?" not in n.applied for n in c.nodes.values())
    assert all("kept" in n.applied for n in c.nodes.values())
    assert_safety(c)


def test_no_quorum_means_no_leader_and_no_commits():
    c = elected(2)
    for i in list(c.nodes)[:3]:
        c.crash(i)                                                          # 3 of 5 down
    c.step(2000)
    assert c.leader() is None
    assert all(n.commit_index == 0 for n in c.nodes.values())


def test_vote_requires_up_to_date_log():
    c = elected(6)
    c.submit("x"); c.run_until(lambda: c.committed_everywhere(1))
    n = c.nodes[next(i for i, x in c.nodes.items() if x.state == FOLLOWER)]
    stale = Msg(src=99, dst=n.id, kind="vote_req", term=n.term + 1, body={"last_index": 0, "last_term": 0})
    n.net.down.add(99)
    n.on_message(stale, c.now)
    assert n.voted_for != 99                                                # an empty-log candidate is refused


def test_a_node_votes_at_most_once_per_term():
    c = Cluster(3, seed=1)
    n = c.nodes[0]
    c.net.down.update({1, 2})
    for cand in (1, 2):
        n.on_message(Msg(cand, 0, "vote_req", 1, {"last_index": 0, "last_term": 0}), 0)
    assert n.voted_for == 1 and n.term == 1


def test_stale_term_append_is_rejected_and_does_not_reset_state():
    c = elected(8)
    f = next(n for n in c.nodes.values() if n.state == FOLLOWER)
    before = (f.term, list(f.log))
    f.on_message(Msg(0, f.id, "append_req", f.term - 1,
                     {"prev_index": 0, "prev_term": 0, "entries": [(0, "evil")], "leader_commit": 5}), c.now)
    assert (f.term, f.log) == before and f.commit_index < 5


def test_conflicting_follower_entries_are_truncated():
    c = Cluster(3, seed=1)
    f = c.nodes[1]
    f.term = 2
    f.log = [(1, "a"), (1, "stale1"), (1, "stale2")]
    c.net.down.add(0)
    f.on_message(Msg(0, 1, "append_req", 3, {"prev_index": 1, "prev_term": 1,
                                             "entries": [(3, "b")], "leader_commit": 0}), 0)
    assert f.log == [(1, "a"), (3, "b")]


def test_leader_does_not_commit_old_term_entries_by_counting_replicas():
    """Raft 5.4.2: an entry from a previous term only becomes committed indirectly."""
    c = Cluster(3, seed=1)
    n = c.nodes[0]
    n.state, n.term = LEADER, 5
    n.log = [(2, "old")]
    n.next_index, n.match_index = {1: 1, 2: 1}, {1: 1, 2: 1}
    n.advance_commit()
    assert n.commit_index == 0
    n.log.append((5, "current")); n.match_index = {1: 2, 2: 1}
    n.advance_commit()
    assert n.commit_index == 2


def test_survives_message_drops():
    c = elected(9, drop=0.15)
    for i in range(8):
        c.submit(i); c.step(40)
    c.step(2500)
    assert max(n.commit_index for n in c.nodes.values()) >= 6
    assert_safety(c)


@pytest.mark.parametrize("seed", range(30, 40))
def test_random_crashes_and_partitions_never_violate_safety(seed):
    rng = random.Random(seed)
    c = Cluster(5, seed=seed, drop=0.05)
    for step in range(60):
        r = rng.random()
        ids = list(c.nodes)
        if r < 0.25: c.crash(rng.choice(ids))
        elif r < 0.5: c.restart(rng.choice(ids))
        elif r < 0.6:
            a = set(rng.sample(ids, 2)); c.net.partition(a, set(ids) - a)
        elif r < 0.7: c.net.heal()
        c.submit(f"cmd{step}")
        c.step(rng.randint(20, 120))
        assert_safety(c)
