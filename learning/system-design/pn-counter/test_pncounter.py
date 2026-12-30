import itertools
import random

import pytest
from fastapi.testclient import TestClient

from app import create_app
from pncounter import GCounter, PNCounter, simulate


def rand_counter(rng, rid):
    c = PNCounter(rid)
    for _ in range(rng.randint(0, 6)):
        (c.increment if rng.random() < .6 else c.decrement)(rng.randint(0, 5))
    return c


def rand_replicas(rng, k=3):
    # states that came from independent histories, plus some that already know about each other
    rs = [rand_counter(rng, f"r{i}") for i in range(k)]
    if rng.random() < .5:
        rs[1].merge(rs[0])
    return rs


def test_gcounter_merge_is_elementwise_max_and_total_sums():
    a, b = GCounter("a"), GCounter("b")
    a.increment(3); b.increment(5)
    a.merge(b); b.merge(a)
    assert a.slots == b.slots == {"a": 3, "b": 5} and a.total() == 8


def test_gcounter_cannot_decrease():
    with pytest.raises(ValueError): GCounter("a").increment(-1)


def test_pncounter_value_is_p_minus_n():
    c = PNCounter("a"); c.increment(10); c.decrement(4)
    assert c.value == 6 and c.state() == {"p": {"a": 10}, "n": {"a": 4}}


def test_value_can_go_negative():
    c = PNCounter("a"); c.decrement(3)
    assert c.value == -3


def test_the_naive_add_merge_is_NOT_idempotent_but_ours_is():
    a, b = PNCounter("a"), PNCounter("b")
    a.increment(2); b.increment(3)
    naive = a.value + b.value
    a.merge(b); a.merge(b); a.merge(b)                       # same update delivered three times
    assert a.value == 5 == naive and a.value != naive + 3 + 3


@pytest.mark.parametrize("seed", range(100))
def test_merge_laws_commutative_associative_idempotent(seed):
    rng = random.Random(seed)
    a, b, c = rand_replicas(rng)
    # commutative
    x, y = a.clone(), b.clone(); x.merge(b); y.merge(a)
    assert x.state() == y.state()
    # associative: (a v b) v c == a v (b v c)
    l = a.clone(); l.merge(b); l.merge(c)
    bc = b.clone(); bc.merge(c); r = a.clone(); r.merge(bc)
    assert l.state() == r.state()
    # idempotent
    z = a.clone(); z.merge(b); once = z.state(); z.merge(b); z.merge(a)
    assert z.state() == once


@pytest.mark.parametrize("seed", range(40))
def test_any_merge_order_converges_to_the_true_total(seed):
    rng = random.Random(seed)
    reps = [rand_counter(rng, f"r{i}") for i in range(4)]
    truth = sum(r.value for r in reps)                       # independent histories: values simply add
    for perm in itertools.islice(itertools.permutations(range(4)), 6):
        fresh = [r.clone() for r in reps]
        for _ in range(2):
            for i in perm:
                for j in range(4):
                    fresh[j].merge(fresh[i])
        assert {f.value for f in fresh} == {truth}


def test_merge_is_monotonic_never_loses_information():
    a, b = PNCounter("a"), PNCounter("b")
    a.increment(5); b.increment(2)
    before = dict(a.P.slots)
    a.merge(b)
    assert all(a.P.slots[k] >= v for k, v in before.items())
    stale = PNCounter("b"); stale.increment(1)                # an OLDER state of replica b arrives late
    a.merge(stale)
    assert a.P.slots["b"] == 2


def test_simulation_partitioned_replicas_disagree_then_agree_on_the_true_value():
    r = simulate(replicas=3, ops=300, seed=7)
    assert len(set(r["before_merge"])) > 1
    assert set(r["after_merge"]) == {r["truth"]}


@pytest.mark.parametrize("bad", [{"p": {"a": -1}, "n": {}}, {"p": {"a": 1.5}, "n": {}}, {"p": {"a": True}, "n": {}},
                                 {"p": {"bad id!": 1}, "n": {}}, {"p": {}}, {"p": {}, "n": {}, "x": 1}, "str", [1],
                                 {"p": {"a": 2**60}, "n": {}}])
def test_merge_rejects_malformed_or_hostile_state(bad):
    c = PNCounter("a")
    with pytest.raises(ValueError):
        c.merge(bad)
    assert c.state() == {"p": {}, "n": {}}                   # nothing half-applied


def test_replica_count_is_bounded():
    c = PNCounter("a")
    with pytest.raises(ValueError):
        c.merge({"p": {f"r{i}": 1 for i in range(2000)}, "n": {}})


TOKEN = "replica-token-0123456"
H = {"Authorization": f"Bearer {TOKEN}"}


def test_http_replicas_partition_then_merge_in_scrambled_order():
    apps = {n: TestClient(create_app(n, TOKEN)) for n in ("a", "b", "c")}
    apps["a"].post("/increment", json={"n": 5}, headers=H)
    apps["b"].post("/increment", json={"n": 2}, headers=H); apps["b"].post("/decrement", json={"n": 1}, headers=H)
    apps["c"].post("/decrement", json={"n": 4}, headers=H)
    assert [apps[n].get("/value").json()["value"] for n in "abc"] == [5, 1, -4]
    def pull(dst, src):
        return apps[dst].post("/merge", json=apps[src].get("/state", headers=H).json(), headers=H)
    for dst, src in [("b", "a"), ("c", "b"), ("a", "c"), ("a", "c"), ("b", "a"), ("c", "a"), ("b", "c")]:
        assert pull(dst, src).status_code == 200
    assert [apps[n].get("/value").json()["value"] for n in "abc"] == [2, 2, 2]


def test_http_auth_and_validation():
    c = TestClient(create_app("a", TOKEN))
    assert c.post("/increment").status_code == 401 and c.get("/state").status_code == 401
    assert c.post("/merge", json={"p": {}, "n": {}}).status_code == 401
    assert c.post("/merge", json={"p": {"x": -1}, "n": {}}, headers=H).status_code == 422
    assert c.post("/increment", json={"n": -1}, headers=H).status_code == 422
    assert c.get("/value").status_code == 200                # value is public, state is not
    with pytest.raises(ValueError): create_app("a", "short")
    with pytest.raises(ValueError): create_app("bad id!", TOKEN)
