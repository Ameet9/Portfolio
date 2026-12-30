import pytest

from failover import FencedStore, Orchestrator, Region, StaleToken, client_write


def make(threshold=3, enforce=True):
    a, b, c = Region("us-east"), Region("eu-west"), Region("ap-south")
    store = FencedStore(enforce=enforce)
    return a, b, c, store, Orchestrator([a, b, c], store, threshold=threshold)


def test_first_region_starts_as_primary_with_token_1():
    a, b, c, store, orch = make()
    assert orch.primary == "us-east" and a.believes_primary and a.token == 1
    assert not b.believes_primary


def test_one_missed_probe_does_not_fail_over():
    a, b, c, store, orch = make(threshold=3)
    a.reachable = False
    orch.tick(); orch.tick()
    assert orch.primary == "us-east"          # only 2 misses


def test_flapping_resets_the_counter():
    a, b, c, store, orch = make(threshold=3)
    for _ in range(10):
        a.reachable = False; orch.tick(); orch.tick()
        a.reachable = True; orch.tick()       # recovers before 3rd miss
    assert orch.primary == "us-east" and orch.epoch == 1


def test_fails_over_after_threshold_and_bumps_token():
    a, b, c, store, orch = make(threshold=3)
    a.alive = False
    for _ in range(3):
        orch.tick()
    assert orch.primary != "us-east"
    new = orch.regions[orch.primary]
    assert new.token == 2 and new.believes_primary


def test_picks_standby_with_least_replication_lag():
    a, b, c, store, orch = make()
    orch.replicate(1, "k", "v1", ["eu-west", "ap-south"])
    orch.replicate(2, "k", "v2", ["ap-south"])        # eu-west lags by one
    a.alive = False
    for _ in range(3):
        orch.tick()
    assert orch.primary == "ap-south"


def test_no_healthy_standby_means_no_promotion():
    a, b, c, store, orch = make()
    a.alive = b.alive = c.alive = False
    for _ in range(6):
        orch.tick()
    assert orch.primary == "us-east" and orch.epoch == 1
    assert any("no healthy standby" in e for e in orch.events)


def test_partitioned_old_primary_keeps_believing_it_is_primary():
    a, b, c, store, orch = make()
    a.reachable = False                      # alive, but cut off from orchestrator
    for _ in range(3):
        orch.tick()
    assert orch.primary != "us-east"
    assert a.believes_primary                # nobody could tell it to stand down


def test_split_brain_WITHOUT_fencing_lets_stale_primary_overwrite():
    a, b, c, store, orch = make(enforce=False)
    assert client_write(a, store, "balance", "100")
    a.reachable = False
    for _ in range(3):
        orch.tick()
    new = orch.regions[orch.primary]
    assert client_write(new, store, "balance", "250")     # legitimate
    assert client_write(a, store, "balance", "100")       # zombie: accepted!
    assert store.data["balance"][0] == "100"              # the newer write was lost


def test_split_brain_WITH_fencing_rejects_stale_primary():
    a, b, c, store, orch = make(enforce=True)
    assert client_write(a, store, "balance", "100")
    a.reachable = False
    for _ in range(3):
        orch.tick()
    new = orch.regions[orch.primary]
    assert client_write(new, store, "balance", "250")
    assert not client_write(a, store, "balance", "100")   # rejected
    assert store.data["balance"] == ("250", 2)
    assert store.rejected == [("us-east", 1)]


def test_store_raises_stale_token_directly():
    s = FencedStore()
    s.write("k", "v", 5, "w")
    with pytest.raises(StaleToken):
        s.write("k", "x", 4, "old")
    s.write("k", "y", 5, "w")                 # equal token is fine (same epoch)
    assert s.data["k"][0] == "y"


def test_tokens_strictly_increase_across_repeated_failovers():
    a, b, c, store, orch = make()
    seen = [orch.epoch]
    for victim in ("us-east", None, None):
        orch.regions[victim or orch.primary].alive = False
        for _ in range(3):
            orch.tick()
        seen.append(orch.epoch)
        if len(seen) == 3:
            break
    assert seen == sorted(set(seen)) and len(seen) >= 3


def test_data_acknowledged_but_not_replicated_is_lost_on_failover():
    """Async replication means a failover has a non-zero RPO. This test pins
    that trade-off down instead of hiding it."""
    a, b, c, store, orch = make()
    orch.replicate(1, "k", "v1", ["eu-west", "ap-south"])
    a.log.append((2, "k", "v2"))              # acked by primary, never shipped
    a.alive = False
    for _ in range(3):
        orch.tick()
    new = orch.regions[orch.primary]
    assert (2, "k", "v2") not in new.log and new.applied_seq == 1


def test_invalid_config_rejected():
    a, b = Region("a"), Region("b")
    with pytest.raises(ValueError):
        Orchestrator([a, b], FencedStore(), threshold=0)
    with pytest.raises(ValueError):
        Orchestrator([a], FencedStore())
