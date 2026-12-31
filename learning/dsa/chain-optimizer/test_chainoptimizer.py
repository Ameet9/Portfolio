import random

import pytest

from chainoptimizer import (cost_of, min_cost, min_cost_brute, min_cost_memo, naive_left_to_right_cost, parenthesize, solve_table)


def all_parenthesizations(names):
    if len(names) == 1:
        yield names[0]
        return
    for k in range(1, len(names)):
        for l in all_parenthesizations(names[:k]):
            for r in all_parenthesizations(names[k:]):
                yield f"({l}{r})"


def oracle(dims):
    names = [chr(65 + i) for i in range(len(dims) - 1)]
    return min(cost_of(dims, e) for e in all_parenthesizations(names))


def test_the_plans_worked_example():
    dims = [10, 30, 5, 60]
    assert cost_of(dims, "((AB)C)") == 10 * 30 * 5 + 10 * 5 * 60 == 4500
    assert cost_of(dims, "(A(BC))") == 30 * 5 * 60 + 10 * 30 * 60 == 27000
    assert min_cost(dims) == 4500 and parenthesize(dims) == "((AB)C)"


def test_clrs_textbook_instance():
    dims = [30, 35, 15, 5, 10, 20, 25]
    assert min_cost(dims) == min_cost_memo(dims) == min_cost_brute(dims) == 15125
    assert parenthesize(dims) == "((A(BC))((DE)F))"


def test_single_matrix_costs_nothing_and_prints_its_name():
    assert min_cost([4, 7]) == 0 and parenthesize([4, 7]) == "A"
    assert min_cost_brute([4, 7]) == 0 and min_cost_memo([4, 7]) == 0


def test_two_matrices():
    assert min_cost([2, 3, 4]) == 24 and parenthesize([2, 3, 4]) == "(AB)"


def test_invalid_dimensions():
    for bad in ([], [5], [3, 0, 4], [3, -1], [3, 2.5, 4], [True, 2], ["3", 4]):
        for f in (min_cost, min_cost_brute, min_cost_memo, parenthesize, solve_table):
            with pytest.raises(ValueError):
                f(bad)


def test_names_validation_and_custom_names():
    assert parenthesize([1, 2, 3, 4], names=["X", "Y", "Z"]) in ("(X(YZ))", "((XY)Z)")
    with pytest.raises(ValueError):
        parenthesize([1, 2, 3, 4], names=["X"])


def test_more_than_26_matrices_get_unique_names():
    dims = [2] * 31
    expr = parenthesize(dims)
    assert "<26>" in expr and "<29>" in expr and min_cost(dims) == cost_of(dims, expr)


def test_square_matrices_all_orders_cost_the_same():
    assert min_cost([5] * 8) == 6 * 125


def test_dimension_of_one_makes_vectors_cheap():
    dims = [1, 100, 1, 100, 1]
    assert min_cost(dims) == cost_of(dims, parenthesize(dims)) == oracle(dims)


@pytest.mark.parametrize("seed", range(40))
def test_all_variants_agree_with_exhaustive_enumeration(seed):
    rng = random.Random(seed)
    n = rng.randint(1, 8)
    dims = [rng.randint(1, 30) for _ in range(n + 1)]
    want = oracle(dims)
    assert min_cost_brute(dims) == min_cost_memo(dims) == min_cost(dims) == want


@pytest.mark.parametrize("seed", range(40))
def test_reconstructed_parenthesization_realises_the_optimal_cost(seed):
    rng = random.Random(100 + seed)
    dims = [rng.randint(1, 50) for _ in range(rng.randint(2, 40))]
    expr = parenthesize(dims)
    assert cost_of(dims, expr) == min_cost(dims)                       # independent evaluator, not the DP's own table
    assert min_cost(dims) <= naive_left_to_right_cost(dims)
    assert expr.count("(") == expr.count(")") == len(dims) - 2         # n matrices -> n-1 multiplications -> n-1 pairs


def test_table_shape_and_diagonal():
    cost, split = solve_table([3, 4, 5, 6])
    assert len(cost) == 3 and all(cost[i][i] == 0 for i in range(3)) and split[1][1] == -1
    assert cost[0][2] == min_cost([3, 4, 5, 6])
    assert cost[1][2] == 4 * 5 * 6


def test_cost_of_rejects_bad_expressions():
    with pytest.raises(ValueError):
        cost_of([2, 3, 4], "(AA)")                                      # shapes 2x3 * 2x3 incompatible
    with pytest.raises(ValueError):
        cost_of([2, 3, 4], "(AB)C")
    with pytest.raises(ValueError):
        cost_of([2, 3, 4], "(AZ)")


def test_large_chain_is_fast_and_memo_survives_deep_recursion():
    dims = [random.Random(1).randint(1, 20) for _ in range(301)]
    assert min_cost_memo(dims) == min_cost(dims)


def test_iteration_order_matters_row_by_row_fill_is_wrong():
    # documents WHY the table is filled by increasing chain length: a naive i-then-j fill reads cells that are still 0
    dims = [30, 35, 15, 5, 10, 20, 25]; n = 6
    cost = [[0] * n for _ in range(n)]
    for i in range(n):
        for j in range(i + 1, n):
            cost[i][j] = min(cost[i][k] + cost[k + 1][j] + dims[i] * dims[k + 1] * dims[j + 1] for k in range(i, j))
    assert cost[0][n - 1] != 15125


def knuth_restricted(dims):
    """Knuth's optimisation (opt[i][j-1] <= opt[i][j] <= opt[i+1][j]) applied to matrix chain."""
    n = len(dims) - 1
    cost = [[0] * n for _ in range(n)]
    opt = [[0] * n for _ in range(n)]
    for i in range(n):
        opt[i][i] = i
    for length in range(2, n + 1):
        for i in range(n - length + 1):
            j = i + length - 1
            lo, hi = opt[i][j - 1], min(opt[i + 1][j], j - 1)
            best = None
            for k in range(lo, hi + 1):
                c = cost[i][k] + cost[k + 1][j] + dims[i] * dims[k + 1] * dims[j + 1]
                if best is None or c < best:
                    best, opt[i][j] = c, k
            cost[i][j] = best if best is not None else 10**18
    return cost[0][n - 1]


def test_knuth_optimisation_does_not_apply_to_matrix_chain():
    # The quadrangle-inequality precondition fails for MCM, so restricting k to [opt[i][j-1], opt[i+1][j]] gives wrong answers.
    dims = [14, 2, 9, 17, 16, 13, 10]
    assert knuth_restricted(dims) != min_cost(dims)
