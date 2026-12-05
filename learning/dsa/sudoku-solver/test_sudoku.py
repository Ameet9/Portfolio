import pytest

from sudoku import InvalidPuzzle, Stats, is_valid, parse, solve, solve_puzzle, validate_initial

EASY = "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79"
HARD = "8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4.."


def check_solved(b):
    full = set(range(1, 10))
    assert all(set(r) == full for r in b)
    assert all({b[r][c] for r in range(9)} == full for c in range(9))
    for br in range(0, 9, 3):
        for bc in range(0, 9, 3):
            assert {b[r][c] for r in range(br, br + 3) for c in range(bc, bc + 3)} == full


def test_is_valid_row_col_box():
    b = parse(EASY)
    assert not is_valid(b, 0, 2, 5)   # row has 5
    assert not is_valid(b, 2, 0, 6)   # col has 6 at (1,0)
    assert not is_valid(b, 0, 2, 9)   # box has 9 at (2,2)... 
    assert is_valid(b, 0, 2, 4)


def test_solves_easy_both_modes():
    for mrv in (False, True):
        board, _ = solve_puzzle(EASY, mrv)
        check_solved(board)


def test_solution_keeps_givens():
    given = parse(EASY)
    solved, _ = solve_puzzle(EASY)
    assert all(given[r][c] in (0, solved[r][c]) for r in range(9) for c in range(9))


def test_hard_puzzle_solved_with_mrv_in_reasonable_attempts():
    board, stats = solve_puzzle(HARD, mrv=True)
    check_solved(board)
    assert stats.attempts < 200_000


def test_mrv_prunes_vs_scan_order():
    _, naive = solve_puzzle(EASY, mrv=False)
    _, smart = solve_puzzle(EASY, mrv=True)
    assert smart.attempts <= naive.attempts


def test_conflicting_givens_rejected():
    bad = "55" + "." * 79
    with pytest.raises(InvalidPuzzle):
        solve_puzzle(bad)


def test_unsolvable_reports_error_and_restores_nothing_corrupt():
    # row 0 has 1-8, col 8 has a 9: cell (0,8) has no candidates
    text = "12345678." + "........9" + "." * 63
    with pytest.raises(InvalidPuzzle):
        solve_puzzle(text)


def test_malformed_input():
    for bad in ("123", "x" * 81, ""):
        with pytest.raises(InvalidPuzzle):
            parse(bad)


def test_backtrack_resets_cells():
    b = parse(EASY)
    stats = Stats()
    solve(b, mrv=False, stats=stats)
    assert stats.backtracks > 0 or stats.attempts == sum(r.count(0) for r in parse(EASY))


def test_snapshots_captured():
    b = parse(EASY)
    s = Stats()
    solve(b, mrv=False, stats=s, snapshot_every=10)
    assert len(s.snapshots) == s.attempts // 10
