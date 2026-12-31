import random

import pytest

from rotatefind import CircularLogFinder, contains, find_min, find_min_with_duplicates, linear_search, search


def rotate(a, k):
    k %= max(len(a), 1)
    return a[k:] + a[:k]


@pytest.mark.parametrize("a,t,exp", [
    ([4, 5, 6, 7, 0, 1, 2], 0, 4), ([4, 5, 6, 7, 0, 1, 2], 3, -1), ([1], 1, 0), ([1], 0, -1), ([3, 1], 1, 1),
    ([3, 1], 3, 0), ([], 5, -1), ([1, 2, 3], 3, 2), ([5, 1, 2, 3, 4], 5, 0)])
def test_search_known(a, t, exp):
    assert search(a, t) == exp


@pytest.mark.parametrize("n", [1, 2, 3, 7, 16])
def test_search_every_rotation_every_target(n):
    base = list(range(10, 10 + 2 * n, 2))
    for k in range(n + 2):  # includes k == n (a full rotation) and k > n
        a = rotate(base, k)
        for t in range(8, 12 + 2 * n):
            assert search(a, t) == linear_search(a, t)


def test_find_min_all_rotations():
    base = list(range(1, 12))
    for k in range(len(base) + 1):
        a = rotate(base, k)
        assert a[find_min(a)] == 1
    with pytest.raises(ValueError):
        find_min([])


def test_find_min_tiny():
    assert find_min([1, 2]) == 0
    assert find_min([2, 1]) == 1
    assert find_min([5]) == 0


def test_contains_with_duplicates_hard_cases():
    assert contains([1, 0, 1, 1, 1], 0) and not contains([1, 0, 1, 1, 1], 2)
    b = [1, 1, 1, 1, 0, 1, 1]
    assert contains(b, 0) and contains(b, 1) and not contains(b, 5)
    assert not contains([], 1)
    assert contains([2, 2, 2], 2) and not contains([2, 2, 2], 3)


@pytest.mark.parametrize("seed", range(250))
def test_duplicates_agree_with_oracle(seed):
    rng = random.Random(seed)
    base = sorted(rng.randint(0, 6) for _ in range(rng.randint(1, 12)))
    a = rotate(base, rng.randint(0, 14))
    for t in range(-1, 9):
        assert contains(a, t) == (t in a)
    assert find_min_with_duplicates(a) == min(a)


@pytest.mark.parametrize("seed", range(100))
def test_unique_agree_with_oracle_random_sizes(seed):
    rng = random.Random(seed)
    base = sorted(rng.sample(range(100), rng.randint(1, 30)))
    a = rotate(base, rng.randint(0, 40))
    for t in rng.sample(range(-2, 102), 15):
        assert search(a, t) == linear_search(a, t)


def test_find_min_with_duplicates_empty():
    with pytest.raises(ValueError):
        find_min_with_duplicates([])


def test_logarithmic_reads_on_unique_input_and_linear_on_degenerate_duplicates():
    class Counting(list):
        reads = 0

        def __getitem__(self, i):
            Counting.reads += 1
            return super().__getitem__(i)

    a = Counting(rotate(list(range(100_000)), 33_333))
    Counting.reads = 0
    assert search(a, 77_777) >= 0
    assert Counting.reads < 100
    d = Counting([1] * 5_000 + [0] + [1] * 5_000)
    Counting.reads = 0
    assert not contains(d, 2)  # absent value: every step has a[lo] == a[mid] == a[hi], so it shrinks by one per iteration
    assert Counting.reads > 5_000  # the O(n) degradation caused by duplicates, made visible


def test_circular_log_wraps_and_finds_by_timestamp():
    log = CircularLogFinder(5)
    for i in range(1, 9):  # 8 writes into 5 slots: the oldest 3 are overwritten
        log.append(i * 10, f"line{i}")
    stamps = [t for t, _ in log.buf]
    assert stamps != sorted(stamps)  # genuinely rotated
    assert log.line_at(80) == "line8" and log.line_at(40) == "line4"
    assert log.line_at(30) is None and log.line_at(10) is None and log.line_at(55) is None


def test_circular_log_before_wrap_and_edge_sizes():
    log = CircularLogFinder(3)
    assert log.find(1) == -1 and log.newest_ts() is None
    log.append(5, "a")
    log.append(7, "b")
    assert log.line_at(7) == "b" and log.newest_ts() == 7
    one = CircularLogFinder(1)
    for t in (1, 2, 3):
        one.append(t, str(t))
    assert one.line_at(3) == "3" and one.line_at(2) is None


def test_circular_log_validation():
    with pytest.raises(ValueError):
        CircularLogFinder(0)
    log = CircularLogFinder(2)
    log.append(5, "x")
    with pytest.raises(ValueError):
        log.append(4, "y")


@pytest.mark.parametrize("cap,writes", [(2, 2), (2, 3), (4, 4), (4, 9), (7, 20), (3000, 4500)])
def test_circular_log_matches_linear_oracle(cap, writes):
    log = CircularLogFinder(cap)
    for i in range(writes):
        log.append(i * 3, f"l{i}")
    live = {t for t, _ in log.buf}
    for t in range(-3, writes * 3 + 3):
        assert (log.find(t) >= 0) == (t in live)
        if t in live:
            assert log.buf[log.find(t)][0] == t


def test_non_decreasing_check_uses_the_newest_entry_after_wrapping():
    log = CircularLogFinder(3)
    for t in (1, 2, 3, 4):  # buffer is now [4, 2, 3]; the newest entry is NOT the last slot
        log.append(t, str(t))
    assert log.newest_ts() == 4
    with pytest.raises(ValueError):
        log.append(3, "late")
