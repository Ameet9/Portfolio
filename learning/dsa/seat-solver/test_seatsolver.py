import itertools
import pytest

from seatsolver import count_bitmask, count_symmetric, is_valid, render, solve_backtrack, solve_bitmask

KNOWN = {0: 1, 1: 1, 2: 0, 3: 0, 4: 2, 5: 10, 6: 4, 7: 40, 8: 92, 9: 352, 10: 724}   # OEIS A000170


@pytest.mark.parametrize("n,expected", KNOWN.items())
def test_known_solution_counts_for_all_variants(n, expected):
    assert len(solve_backtrack(n)) == expected
    assert len(solve_bitmask(n)) == expected
    assert count_bitmask(n) == expected
    assert count_symmetric(n) == expected


def test_n12_count():
    assert count_bitmask(12) == 14200 and count_symmetric(12) == 14200


def test_every_returned_board_is_valid_and_distinct():
    for n in (4, 6, 8):
        for f in (solve_backtrack, solve_bitmask):
            sols = f(n)
            assert all(is_valid(b) for b in sols) and len({tuple(b) for b in sols}) == len(sols)


def test_both_solvers_find_the_same_set_of_boards():
    for n in range(0, 10):
        assert {tuple(b) for b in solve_backtrack(n)} == {tuple(b) for b in solve_bitmask(n)}


def test_is_valid_rejects_attacks_and_non_permutations():
    assert is_valid([1, 3, 0, 2])
    assert not is_valid([0, 1, 2, 3])          # diagonal
    assert not is_valid([0, 0, 1, 2])          # column reuse
    assert not is_valid([0, 2, 4, 1, 5])       # not a permutation of 0..n-1
    assert not is_valid([0, 2, 1])             # adjacent diagonal 2,1
    assert not is_valid([0, 0, 5])            # no diagonal clash but repeated/out-of-range columns
    assert is_valid([])


def test_is_valid_oracle_matches_brute_force_permutation_count_for_n6():
    assert sum(is_valid(list(p)) for p in itertools.permutations(range(6))) == 4


def test_solution_for_n8_is_the_first_lexicographic_one():
    assert solve_backtrack(8)[0] == [0, 4, 7, 5, 2, 6, 1, 3]
    assert solve_bitmask(8)[0] == [0, 4, 7, 5, 2, 6, 1, 3]


def test_render_ascii():
    assert render([1, 3, 0, 2]) == ". Q . .\n. . . Q\nQ . . .\n. . Q ."
    assert render([]) == ""


def test_negative_and_non_integer_n_rejected():
    for f in (solve_backtrack, solve_bitmask, count_bitmask, count_symmetric):
        for bad in (-1, 2.5, "8", None):
            with pytest.raises(ValueError):
                f(bad)


def test_solution_sets_are_closed_under_mirror_and_rotation_symmetry():
    sols = {tuple(b) for b in solve_bitmask(8)}
    assert all(tuple(reversed(b)) in sols for b in sols)                     # vertical flip
    assert all(tuple(7 - c for c in b) in sols for b in sols)                # horizontal mirror
    assert all(tuple(b.index(i) for i in range(8)) in sols for b in sols)    # transpose


def test_each_solution_has_one_queen_per_row_and_column():
    for b in solve_bitmask(7):
        assert len(b) == 7 and len(set(b)) == 7
