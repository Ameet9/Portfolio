import random

import pytest

from intervals import (can_attend_all, find_conflicts, merge_intervals, min_meeting_rooms,
                       min_meeting_rooms_two_pointers, overlaps, parse, report)


def test_overlap_touching_is_not_overlap():
    assert not overlaps((540, 600), (600, 660))
    assert overlaps((540, 601), (600, 660))


def test_merge_basic_nested_and_disjoint():
    assert merge_intervals([(1, 3), (2, 6), (8, 10)]) == [(1, 6), (8, 10)]
    assert merge_intervals([(1, 10), (2, 3), (4, 5)]) == [(1, 10)]
    assert merge_intervals([(1, 2), (3, 4)]) == [(1, 2), (3, 4)]


def test_merge_keeps_back_to_back_separate_unsorted_input():
    assert merge_intervals([(600, 660), (540, 600)]) == [(540, 600), (600, 660)]


def test_merge_empty_and_single():
    assert merge_intervals([]) == []
    assert merge_intervals([(1, 2)]) == [(1, 2)]


def test_invalid_interval_rejected():
    with pytest.raises(ValueError):
        merge_intervals([(5, 5)])


def test_can_attend_all():
    assert can_attend_all([(540, 600), (600, 660)])
    assert not can_attend_all([(540, 601), (600, 660)])
    assert can_attend_all([])


def test_find_conflicts():
    assert find_conflicts([(1, 5), (4, 8), (9, 10)]) == [((1, 5), (4, 8))]
    assert find_conflicts([(1, 2), (2, 3)]) == []


def test_min_rooms_cases():
    assert min_meeting_rooms([]) == 0
    assert min_meeting_rooms([(0, 30), (5, 10), (15, 20)]) == 2
    assert min_meeting_rooms([(7, 10), (2, 4)]) == 1
    assert min_meeting_rooms([(1, 5), (1, 5), (1, 5)]) == 3
    assert min_meeting_rooms([(1, 2), (2, 3)]) == 1   # touching reuses the room


def test_heap_and_two_pointer_agree_on_random_input():
    rng = random.Random(1)
    for _ in range(200):
        iv = []
        for _ in range(rng.randint(0, 15)):
            s = rng.randint(0, 50)
            iv.append((s, s + rng.randint(1, 20)))
        assert min_meeting_rooms(iv) == min_meeting_rooms_two_pointers(iv)


def test_rooms_at_least_one_when_conflicts_exist():
    iv = [(1, 5), (4, 8)]
    assert find_conflicts(iv) and min_meeting_rooms(iv) >= 2


def test_parse_and_report():
    assert parse("09:30-10:00") == (570, 600)
    out = report(["09:00-10:00", "09:30-11:00"])
    assert "09:00-11:00" in out and "Min rooms: 2" in out
