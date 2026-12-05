import pytest

from nqueens import is_safe, render_board, solve, solve_bitmask

KNOWN = {1: 1, 2: 0, 3: 0, 4: 2, 5: 10, 6: 4, 7: 40, 8: 92}


@pytest.mark.parametrize("n,expected", KNOWN.items())
def test_solution_counts_match_known_values(n, expected):
    assert solve(n).solutions == expected


@pytest.mark.parametrize("n,expected", KNOWN.items())
def test_bitmask_agrees_with_list_solver(n, expected):
    assert solve_bitmask(n)[0] == expected


def test_every_solution_is_valid_and_unique():
    stats = solve(6)
    assert len({tuple(s) for s in stats.found}) == stats.solutions
    for sol in stats.found:
        for row, col in enumerate(sol):
            assert is_safe(sol, row, col)


def test_is_safe_detects_column_and_diagonals():
    positions = [1, -1, -1, -1]
    assert not is_safe(positions, 1, 1)  # same column
    assert not is_safe(positions, 1, 0)  # diagonal
    assert not is_safe(positions, 1, 2)  # diagonal
    assert is_safe(positions, 1, 3)


def test_trace_contains_place_and_backtrack_lines():
    lines: list[str] = []
    solve(4, lines.append)
    text = "\n".join(lines)
    assert "Placing queen at row 0, col 0" in text
    assert "Backtrack: undoing row" in text
    assert "Solution #2" in text


def test_every_placement_is_either_undone_or_part_of_a_solution_path():
    stats = solve(6)
    assert stats.backtracks > 0
    assert stats.placements == stats.backtracks  # full search undoes everything


def test_stop_after_limits_search():
    assert solve(8, stop_after=1).solutions == 1


def test_invalid_n_raises():
    with pytest.raises(ValueError):
        solve(0)
    with pytest.raises(ValueError):
        solve_bitmask(0)


def test_render_board_shape():
    out = render_board([1, 3, 0, 2], 4).splitlines()
    assert out[0] == ". Q . ."
    assert len(out) == 4
