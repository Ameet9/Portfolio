import random

import pytest

from topk import _key, count_words, main, partition, quickselect, top_k_heap, top_k_quickselect, top_k_sort


def test_count_words_normalises_case_and_punctuation():
    assert count_words("The the, THE cat.") == {"the": 3, "cat": 1}


def test_partition_invariant_for_every_pivot():
    base = [("a", 5), ("b", 1), ("c", 9), ("d", 3), ("e", 7), ("f", 3)]
    for pivot_index in range(len(base)):
        arr = list(base)
        pivot = _key(arr[pivot_index])
        p = partition(arr, 0, len(arr) - 1, pivot_index)
        assert _key(arr[p]) == pivot
        assert all(_key(x) < pivot for x in arr[:p])
        assert all(_key(x) > pivot for x in arr[p + 1:])
        assert sorted(arr) == sorted(base)  # a permutation


def test_known_example():
    counts = {"a": 5, "b": 3, "c": 9, "d": 1}
    assert top_k_quickselect(counts, 2) == [("c", 9), ("a", 5)]


def test_ties_broken_deterministically_by_word():
    counts = {"b": 2, "a": 2, "c": 2}
    assert top_k_quickselect(counts, 2) == [("a", 2), ("b", 2)]


@pytest.mark.parametrize("k", [0, -3])
def test_non_positive_k(k):
    assert top_k_quickselect({"a": 1}, k) == []
    assert top_k_sort({"a": 1}, k) == []
    assert top_k_heap({"a": 1}, k) == []


def test_k_larger_than_distinct_words():
    counts = {"a": 2, "b": 1}
    assert top_k_quickselect(counts, 10) == [("a", 2), ("b", 1)]


def test_empty():
    assert top_k_quickselect({}, 3) == []


@pytest.mark.parametrize("seed", range(40))
def test_all_three_agree_on_random_input(seed):
    rng = random.Random(seed)
    counts = {f"w{i}": rng.randint(1, 8) for i in range(rng.randint(1, 60))}
    k = rng.randint(1, 70)
    expected = top_k_sort(counts, k)
    assert top_k_heap(counts, k) == expected
    assert top_k_quickselect(counts, k, random.Random(seed)) == expected


def test_survives_already_sorted_and_all_equal_counts():
    n = 3000  # fixed pivot would be O(n^2) here; random pivot + unique keys is fine
    ascending = {f"w{i:05d}": i for i in range(n)}
    assert top_k_quickselect(ascending, 5)[0] == ("w02999", 2999)
    equal = {f"w{i:05d}": 1 for i in range(n)}
    assert [w for w, _ in top_k_quickselect(equal, 3)] == ["w00000", "w00001", "w00002"]


def test_quickselect_in_place_prefix_property():
    arr = [(f"w{i}", i) for i in range(50)]
    random.Random(3).shuffle(arr)
    quickselect(arr, 7, random.Random(3))
    assert {c for _, c in arr[:7]} == set(range(43, 50))


def test_cli(tmp_path, capsys):
    f = tmp_path / "t.txt"
    f.write_text("a a a b b c")
    assert main([str(f), "-k", "2"]) == 0
    out = capsys.readouterr().out.split()
    assert out == ["3", "a", "2", "b"]
