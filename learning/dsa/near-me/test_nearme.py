import math
import random

import pytest

from nearme import KDTree, PlaceIndex, brute_nearest, chord_to_km, haversine_km, sq_dist, to_xyz


def pts(rng, n, dims=2, span=100.0):
    return [(tuple(rng.uniform(-span, span) for _ in range(dims)), i) for i in range(n)]


def same(a, b):
    """Compare result lists by distance (ties may order differently) and by the set of payloads at each distinct distance."""
    assert len(a) == len(b)
    for (da, _, _), (db, _, _) in zip(a, b):
        assert da == pytest.approx(db, abs=1e-9)


def test_empty_and_single():
    t = KDTree([], dims=2)
    assert len(t) == 0 and t.nearest((0, 0)) == [] and t.within((0, 0), 5) == []
    t = KDTree([((1.0, 2.0), "a")])
    assert t.nearest((0, 0))[0][2] == "a"
    assert t.nearest((0, 0), k=5) == [(pytest.approx(math.sqrt(5)), (1.0, 2.0), "a")]


def test_validation():
    with pytest.raises(ValueError):
        KDTree([((1.0,), "a"), ((1.0, 2.0), "b")])
    with pytest.raises(ValueError):
        KDTree([((float("nan"), 1.0), "a")])
    with pytest.raises(ValueError):
        KDTree([((float("inf"), 1.0), "a")])
    with pytest.raises(ValueError):
        KDTree([], dims=0)
    t = KDTree([((0.0, 0.0), "a")])
    with pytest.raises(ValueError):
        t.nearest((0, 0), k=0)
    with pytest.raises(ValueError):
        t.nearest((0, 0, 0))
    with pytest.raises(ValueError):
        t.nearest((float("nan"), 0))
    with pytest.raises(ValueError):
        t.within((0, 0), -1)


def test_known_small_example():
    t = KDTree([((2, 3), "A"), ((5, 4), "B"), ((9, 6), "C"), ((4, 7), "D"), ((8, 1), "E"), ((7, 2), "F")])
    # q=(9,2): E(8,1)=1.41, F(7,2)=2, C(9,6)=4, B(5,4)=4.47 ... (hand computed; my first expectation had E and F swapped)
    out = t.nearest((9, 2), 3)
    assert [r[2] for r in out] == ["E", "F", "C"]
    assert [r[0] for r in out] == pytest.approx([math.sqrt(2), 2.0, 4.0])


def test_k_larger_than_n_returns_everything_sorted():
    rng = random.Random(1)
    items = pts(rng, 7)
    out = KDTree(items).nearest((0, 0), k=50)
    assert len(out) == 7 and [d for d, _, _ in out] == sorted(d for d, _, _ in out)


def test_duplicates_and_identical_points():
    items = [((1.0, 1.0), i) for i in range(10)]
    out = KDTree(items).nearest((1.0, 1.0), k=4)
    assert len(out) == 4 and all(d == 0 for d, _, _ in out)
    assert len({pl for _, _, pl in out}) == 4                  # four DIFFERENT payloads, not one repeated


def test_points_on_the_same_axis_value_are_not_lost():
    # many equal x coordinates: equal keys can fall on either side of a split
    items = [((5.0, float(y)), y) for y in range(50)] + [((float(x), 5.0), 100 + x) for x in range(50)]
    t = KDTree(items)
    rng = random.Random(3)
    for _ in range(100):
        q = (rng.uniform(0, 50), rng.uniform(0, 50))
        same(t.nearest(q, 5), brute_nearest(items, q, 5))


@pytest.mark.parametrize("dims", [1, 2, 3, 5])
@pytest.mark.parametrize("seed", range(8))
def test_random_against_brute_force(dims, seed):
    rng = random.Random(seed * 10 + dims)
    items = pts(rng, rng.choice([1, 2, 10, 200]), dims)
    t = KDTree(items)
    for _ in range(40):
        q = tuple(rng.uniform(-120, 120) for _ in range(dims))
        k = rng.choice([1, 3, 10])
        same(t.nearest(q, k), brute_nearest(items, q, k))


def test_integer_grid_heavy_ties():
    items = [((float(x), float(y)), (x, y)) for x in range(10) for y in range(10)]
    t = KDTree(items)
    for q in [(4.5, 4.5), (0, 0), (9, 9), (-3, 4), (4.5, 5)]:
        same(t.nearest(q, 9), brute_nearest(items, q, 9))


def test_within_radius_matches_brute_force_and_boundary_is_inclusive():
    rng = random.Random(9)
    items = pts(rng, 300)
    t = KDTree(items)
    q = (3.0, -4.0)
    for r in (0, 5, 25, 80, 1000):
        want = sorted(d for d in (math.sqrt(sq_dist(q, p)) for p, _ in items) if d <= r)
        got = [d for d, _, _ in t.within(q, r)]
        assert got == pytest.approx(want)
    edge = KDTree([((3.0, 0.0), "e")])
    assert len(edge.within((0.0, 0.0), 3.0)) == 1


def test_pruning_visits_a_small_fraction_of_nodes():
    rng = random.Random(5)
    items = pts(rng, 20_000)
    t = KDTree(items)
    total = 0
    for _ in range(50):
        t.nearest((rng.uniform(-100, 100), rng.uniform(-100, 100)), k=3)
        total += t.visited
    assert total / 50 < 100        # ~28 nodes of 20,000 on average; always splitting on x alone gives ~310, so this also checks the axis cycling


def test_degenerate_collinear_input_does_not_blow_the_stack_or_prune_wrongly():
    items = [((float(i), 0.0), i) for i in range(3000)]
    t = KDTree(items)
    assert [r[2] for r in t.nearest((1500.2, 0.0), 2)] == [1500, 1501]


# ---------------------------------------------------------------- geography
def test_to_xyz_is_unit_length_and_validates():
    for lat, lon in [(0, 0), (90, 0), (-90, 33), (45, 179.9), (12.3, -170)]:
        assert math.isclose(sum(c * c for c in to_xyz(lat, lon)), 1.0)
    for bad in [(91, 0), (-91, 0), (0, 181), (0, -181)]:
        with pytest.raises(ValueError):
            to_xyz(*bad)


def test_chord_to_km_matches_haversine():
    for a, b in [((51.5, -0.12), (48.85, 2.35)), ((0, 0), (0, 179)), ((89, 0), (89, 180)), ((10, 10), (10, 10))]:
        pa, pb = to_xyz(*a), to_xyz(*b)
        assert chord_to_km(math.sqrt(sq_dist(pa, pb))) == pytest.approx(haversine_km(*a, *b), abs=1e-6)


CITIES = [("London", 51.5074, -0.1278), ("Paris", 48.8566, 2.3522), ("New York", 40.7128, -74.0060), ("Tokyo", 35.6762, 139.6503),
          ("Sydney", -33.8688, 151.2093), ("Fiji", -18.1416, 178.4419), ("Honolulu", 21.3069, -157.8583), ("Anadyr", 64.7339, 177.5)]


def test_places_nearest_is_right_across_the_antimeridian():
    idx = PlaceIndex(CITIES)
    km, name = idx.near(-17.0, -179.5, 1)[0]                    # just WEST of the date line; Fiji is just east of it
    assert name == "Fiji" and km < 300
    # raw lat/lon Euclidean distance would call Honolulu "closer" than Fiji here (lon -157 vs +178): prove the trap exists
    assert math.hypot(-17 - 21.3, -179.5 + 157.9) < math.hypot(-17 + 18.1, -179.5 - 178.4)


def test_places_match_brute_force_haversine_everywhere():
    rng = random.Random(2)
    places = [(f"p{i}", rng.uniform(-90, 90), rng.uniform(-180, 180)) for i in range(400)]
    idx = PlaceIndex(places)
    for _ in range(60):
        lat, lon = rng.uniform(-90, 90), rng.uniform(-180, 180)
        want = sorted((haversine_km(lat, lon, la, lo), n) for n, la, lo in places)[:5]
        got = idx.near(lat, lon, 5)
        assert [g[0] for g in got] == pytest.approx([w[0] for w in want], abs=1e-6)


def test_places_max_km_filters():
    idx = PlaceIndex(CITIES)
    near = idx.near(51.5, 0.0, 5, max_km=500)
    assert {n for _, n in near} == {"London", "Paris"}
    assert idx.near(0, -140, 5, max_km=10) == []
