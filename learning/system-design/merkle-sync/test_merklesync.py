import copy
import random

import pytest

from merklesync import MerkleTree, bucket_hash, bucket_of, diff_trees, naive_diff, repair


def make(n=500):
    return {f"user:{i}": {"name": f"u{i}", "n": i} for i in range(n)}


def test_identical_replicas_have_equal_roots_and_cost_one_comparison():
    a = make(); b = copy.deepcopy(a)
    d = diff_trees(MerkleTree(a), MerkleTree(b))
    assert d.keys() == set() and d.meter.node_comparisons == 1 and d.meter.key_comparisons == 0


def test_root_independent_of_insertion_order():
    a = make(100); b = dict(reversed(list(a.items())))
    assert MerkleTree(a).root == MerkleTree(b).root


def test_value_dict_key_order_does_not_change_hash():
    assert MerkleTree({"k": {"a": 1, "b": 2}}).root == MerkleTree({"k": {"b": 2, "a": 1}}).root


def test_single_change_changes_root_and_is_found_exactly():
    a = make(); b = copy.deepcopy(a); b["user:42"]["name"] = "x"
    ta, tb = MerkleTree(a), MerkleTree(b)
    assert ta.root != tb.root
    d = diff_trees(ta, tb)
    assert d.changed == {"user:42"} and not d.missing_in_b and not d.extra_in_b


def test_missing_extra_and_changed_are_classified():
    a = make(); b = copy.deepcopy(a)
    del b["user:1"]; b["new"] = {"x": 1}; b["user:2"] = "changed"
    d = diff_trees(MerkleTree(a), MerkleTree(b))
    assert (d.missing_in_b, d.extra_in_b, d.changed) == ({"user:1"}, {"new"}, {"user:2"})


def test_record_encoding_is_unambiguous():
    # naive concatenation would make these equal ("ab"+"c" vs "a"+"bc"); length prefixes keep them apart
    assert bucket_hash({"a2": 1}, ["a2"]) != bucket_hash({"a": 21}, ["a"])      # "a2"+"1" == "a"+"21" without length prefixes
    assert bucket_hash({"a": 1, "b": 2}, ["a", "b"]) != bucket_hash({"a": 12}, ["a"])


def test_empty_replicas_and_empty_vs_nonempty():
    assert diff_trees(MerkleTree({}), MerkleTree({})).keys() == set()
    d = diff_trees(MerkleTree({}), MerkleTree({"a": 1}))
    assert d.extra_in_b == {"a"}
    d = diff_trees(MerkleTree({"a": 1}), MerkleTree({}))
    assert d.missing_in_b == {"a"}


def test_bucket_count_validation_and_mismatch():
    for bad in (0, -4, 3, 6, 100):
        with pytest.raises(ValueError):
            MerkleTree({}, bad)
    with pytest.raises(ValueError):
        diff_trees(MerkleTree({}, 4), MerkleTree({}, 8))


def test_single_bucket_tree_is_just_a_leaf():
    a = {"a": 1}; t = MerkleTree(a, 1)
    assert t.height == 0 and t.root == t.levels[0][0]
    assert diff_trees(t, MerkleTree({"a": 2}, 1)).changed == {"a"}


def test_bucket_of_is_stable_and_in_range():
    assert all(0 <= bucket_of(f"k{i}", 64) < 64 for i in range(1000))
    assert bucket_of("alice", 64) == bucket_of("alice", 64)
    counts = [0] * 16
    for i in range(16000): counts[bucket_of(f"user:{i}", 16)] += 1
    assert min(counts) > 800                                         # expected 1000 each


def test_tree_shape():
    t = MerkleTree(make(10), 64)
    assert [len(l) for l in t.levels] == [64, 32, 16, 8, 4, 2, 1] and t.height == 6


def test_work_is_proportional_to_differences_not_dataset_size():
    base = make(4000); b = copy.deepcopy(base); b["user:7"] = "x"
    d = diff_trees(MerkleTree(base, 256), MerkleTree(b, 256))
    assert d.meter.buckets_opened == 1
    assert d.meter.node_comparisons <= 2 * 8 + 1                     # one root-to-leaf path: <= 2 compares per level
    assert d.meter.key_comparisons <= 4000 / 256 * 4                 # one bucket's worth of keys (generous 4x slack for skew)


@pytest.mark.parametrize("seed", range(25))
def test_random_drift_found_exactly_and_repair_converges(seed):
    rng = random.Random(seed)
    a = {f"k{i}": {"v": rng.randint(0, 99)} for i in range(rng.randint(0, 300))}
    b = copy.deepcopy(a)
    for k in rng.sample(sorted(b), min(len(b), rng.randint(0, 10))): b[k] = {"v": -1}
    for k in rng.sample(sorted(b), min(len(b), rng.randint(0, 6))): del b[k]
    for i in range(rng.randint(0, 6)): b[f"new{i}"] = {"v": 0}
    nb = rng.choice([1, 2, 16, 64, 256])
    d = diff_trees(MerkleTree(a, nb), MerkleTree(b, nb))
    n = naive_diff(a, b)
    assert (d.changed, d.missing_in_b, d.extra_in_b) == (n.changed, n.missing_in_b, n.extra_in_b)
    repair(a, b, d)
    assert a == b
    assert MerkleTree(a, nb).root == MerkleTree(b, nb).root


def test_naive_diff_counts_every_key_in_both():
    a, b = make(10), make(10)
    assert naive_diff(a, b).meter.key_comparisons == 20


def test_tree_root_is_a_snapshot_of_construction_time_state():
    a = make(50); ta = MerkleTree(a); root = ta.root
    a["user:1"] = "mutated after build"
    assert ta.root == root                                           # tree does not auto-update (documented: rebuild or update incrementally)
