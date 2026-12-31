import random

import pytest

from gridsum import Fenwick2D, NaiveGrid


def rand_grid(r, c, rng, lo=-50, hi=50):
    return [[rng.randint(lo, hi) for _ in range(c)] for _ in range(r)]


def test_from_grid_matches_naive_everywhere_small():
    rng = random.Random(1)
    g = rand_grid(5, 7, rng)
    f, n = Fenwick2D.from_grid(g), NaiveGrid(g)
    for r1 in range(5):
        for r2 in range(r1, 5):
            for c1 in range(7):
                for c2 in range(c1, 7):
                    assert f.rect_sum(r1, c1, r2, c2) == n.rect_sum(r1, c1, r2, c2)


@pytest.mark.parametrize("shape", [(1, 1), (1, 9), (9, 1), (8, 8), (13, 5), (32, 32), (33, 17)])
def test_random_operations_match_naive(shape):
    rng = random.Random(sum(shape))
    R, C = shape
    g = rand_grid(R, C, rng)
    f, n = Fenwick2D.from_grid(g), NaiveGrid(g)
    for _ in range(300):
        if rng.random() < 0.4:
            r, c, v = rng.randrange(R), rng.randrange(C), rng.randint(-99, 99)
            f.set(r, c, v); n.set(r, c, v)
        else:
            r1, r2 = sorted((rng.randrange(R), rng.randrange(R)))
            c1, c2 = sorted((rng.randrange(C), rng.randrange(C)))
            assert f.rect_sum(r1, c1, r2, c2) == n.rect_sum(r1, c1, r2, c2)


def test_incremental_build_equals_bulk_build():
    rng = random.Random(7)
    g = rand_grid(9, 11, rng)
    a = Fenwick2D(9, 11)
    for r in range(9):
        for c in range(11):
            a.add(r, c, g[r][c])
    b = Fenwick2D.from_grid(g)
    assert a._tree == b._tree


def test_add_accumulates_and_set_overwrites():
    f = Fenwick2D(3, 3)
    f.add(1, 1, 5); f.add(1, 1, 3)
    assert f.get(1, 1) == 8 and f.rect_sum(0, 0, 2, 2) == 8
    f.set(1, 1, 2)
    assert f.get(1, 1) == 2 and f.rect_sum(0, 0, 2, 2) == 2


def test_single_cell_and_full_grid():
    g = [[1, 2], [3, 4]]
    f = Fenwick2D.from_grid(g)
    assert f.rect_sum(1, 0, 1, 0) == 3
    assert f.rect_sum(0, 0, 1, 1) == 10


def test_negative_values_and_large_ints():
    f = Fenwick2D.from_grid([[-5, 10**15], [-10**15, 5]])
    assert f.rect_sum(0, 0, 1, 1) == 0


def test_set_to_same_value_is_noop():
    f = Fenwick2D.from_grid([[4, 4], [4, 4]]); f.set(0, 0, 4)
    assert f.rect_sum(0, 0, 1, 1) == 16


@pytest.mark.parametrize("args", [(-1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 3, 0), (0, 0, 0, 3)])
def test_out_of_range_queries(args):
    with pytest.raises(IndexError):
        Fenwick2D(3, 3).rect_sum(*args)


def test_reversed_corners_rejected():
    with pytest.raises(ValueError):
        Fenwick2D(3, 3).rect_sum(2, 0, 1, 0)
    with pytest.raises(ValueError):
        Fenwick2D(3, 3).rect_sum(0, 2, 0, 1)


@pytest.mark.parametrize("cell", [(-1, 0), (0, -1), (3, 0), (0, 3)])
def test_out_of_range_updates(cell):
    f = Fenwick2D(3, 3)
    for op in (lambda: f.add(*cell, 1), lambda: f.set(*cell, 1), lambda: f.get(*cell)):
        with pytest.raises(IndexError):
            op()


def test_ragged_and_negative_dims_rejected():
    with pytest.raises(ValueError):
        Fenwick2D.from_grid([[1, 2], [3]])
    with pytest.raises(ValueError):
        Fenwick2D(-1, 2)


def test_empty_grid():
    f = Fenwick2D.from_grid([])
    assert (f.rows, f.cols) == (0, 0)
    with pytest.raises(IndexError):
        f.rect_sum(0, 0, 0, 0)


def test_failed_update_leaves_state_untouched():
    f = Fenwick2D.from_grid([[1, 2], [3, 4]])
    with pytest.raises(IndexError):
        f.add(5, 5, 100)
    assert f.rect_sum(0, 0, 1, 1) == 10
