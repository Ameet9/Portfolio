import subprocess
import sys

import pytest

from sharding import DirectoryRouter, ShardedUserStore, moved_fraction, shard_for, stable_hash


def test_hash_is_stable_across_processes():
    code = "from sharding import stable_hash; print(stable_hash('user-42'))"
    outs = {subprocess.run([sys.executable, "-c", code], capture_output=True, text=True).stdout for _ in range(2)}
    assert outs == {f"{stable_hash('user-42')}\n"}


def test_shard_in_range_and_deterministic():
    assert all(0 <= shard_for(f"u{i}", 4) < 4 for i in range(200))
    assert shard_for("abc", 4) == shard_for("abc", 4)
    with pytest.raises(ValueError):
        shard_for("abc", 0)


def test_distribution_is_roughly_even():
    counts = [0] * 4
    for i in range(8000):
        counts[shard_for(f"user-{i}", 4)] += 1
    assert min(counts) > 1700 and max(counts) < 2300


def test_insert_get_routes_to_exactly_one_shard(tmp_path):
    store = ShardedUserStore(tmp_path, 4)
    store.insert_user("u1", "Asha", "a@x.io")
    assert store.get_user("u1") == ("u1", "Asha", "a@x.io")
    assert sum(store.counts()) == 1
    assert store.get_user("missing") is None
    store.close()


def test_sql_injection_is_inert(tmp_path):
    store = ShardedUserStore(tmp_path, 2)
    store.insert_user("u1'; DROP TABLE users;--", "x", "y")
    assert sum(store.counts()) == 1
    store.close()


def test_scatter_gather_finds_across_shards(tmp_path):
    store = ShardedUserStore(tmp_path, 4)
    for i in range(40):
        store.insert_user(f"u{i}", "Sam", f"{i}@x.io")
    assert len(store.find_by_name("Sam")) == 40
    assert sum(1 for c in store.counts() if c) > 1
    store.close()


def test_data_persists_across_reopen(tmp_path):
    s1 = ShardedUserStore(tmp_path, 4)
    s1.insert_user("u9", "N", "n@x.io")
    s1.close()
    s2 = ShardedUserStore(tmp_path, 4)
    assert s2.get_user("u9") is not None
    s2.close()


def test_adding_a_shard_moves_most_keys():
    ids = [f"user-{i}" for i in range(5000)]
    assert moved_fraction(ids, 4, 5) > 0.7      # far above the 20% ideal


def test_directory_move_is_one_entry():
    d = DirectoryRouter(4)
    shard = d.assign("u1")
    d.move("u1", (shard + 1) % 4)
    assert d.assign("u1") == (shard + 1) % 4 and len(d.directory) == 1
