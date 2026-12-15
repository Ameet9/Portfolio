import random
import sqlite3
import threading

import pytest

from querybuilder import QueryBuilder as Q


@pytest.fixture
def conn():
    c = sqlite3.connect(":memory:")
    c.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, age INTEGER, city TEXT, created_at TEXT)")
    c.executemany("INSERT INTO users (name, age, city, created_at) VALUES (?,?,?,?)", [
        ("Alice", 31, "Pune", "2026-01-03"), ("Bob", 24, "Delhi", "2026-02-01"), ("Carol", 45, "Pune", "2026-01-20"),
        ("Dave", 29, None, "2026-03-05"), ("Eve", 38, "Goa", "2026-02-11"), ("100%_sure", 50, "Goa", "2026-04-01")])
    return c


# ---------- SQL shape ----------
def test_plain_select():
    assert Q("users").to_sql() == ("SELECT * FROM users", [])


def test_the_brief_example():
    sql, params = Q("users").where(age__gt=25).order_by("-age").limit(2).to_sql()
    assert sql == "SELECT * FROM users WHERE age > ? ORDER BY age DESC LIMIT ?"
    assert params == [25, 2]


@pytest.mark.parametrize("kw,sql,params", [
    ({"age": 3}, "age = ?", [3]), ({"age__exact": 3}, "age = ?", [3]), ({"age__ne": 3}, "age != ?", [3]),
    ({"age__gte": 3}, "age >= ?", [3]), ({"age__lt": 3}, "age < ?", [3]), ({"age__lte": 3}, "age <= ?", [3]),
    ({"name__contains": "an"}, "name LIKE ? ESCAPE '\\'", ["%an%"]),
    ({"name__startswith": "an"}, "name LIKE ? ESCAPE '\\'", ["an%"]),
    ({"name__endswith": "an"}, "name LIKE ? ESCAPE '\\'", ["%an"]),
    ({"age__in": [1, 2, 3]}, "age IN (?, ?, ?)", [1, 2, 3]),
    ({"age__in": []}, "0 = 1", []),
    ({"city__isnull": True}, "city IS NULL", []), ({"city__isnull": False}, "city IS NOT NULL", []),
    ({"city": None}, "city IS NULL", []), ({"city__ne": None}, "city IS NOT NULL", []),
])
def test_operators_render(kw, sql, params):
    assert Q("users").where(**kw).to_sql() == (f"SELECT * FROM users WHERE {sql}", params)


def test_multiple_conditions_are_anded_and_exclude_negates():
    sql, params = Q("users").where(age__gt=20, city="Pune").exclude(name="Bob").to_sql()
    assert sql == "SELECT * FROM users WHERE age > ? AND city = ? AND NOT (name = ?)"
    assert params == [20, "Pune", "Bob"]


def test_select_order_multi_offset():
    sql, params = Q("users").select("name", "age").order_by("city", "-age").limit(5).offset(10).to_sql()
    assert sql == "SELECT name, age FROM users ORDER BY city ASC, age DESC LIMIT ? OFFSET ?"
    assert params == [5, 10]
    assert Q("users").offset(3).to_sql() == ("SELECT * FROM users LIMIT -1 OFFSET ?", [3])


def test_lazy_nothing_is_rendered_until_to_sql():
    q = Q("users").where(age__gt=1)
    q.where(city="Goa")                       # later calls still affect the final SQL
    assert q.to_sql()[0].endswith("age > ? AND city = ?")


# ---------- safety ----------
EVIL = ["x'; DROP TABLE users;--", "' OR '1'='1", "Robert'); DELETE FROM users;--", '" OR ""="', "\\"]


@pytest.mark.parametrize("evil", EVIL)
def test_malicious_values_are_inert_data(conn, evil):
    q = Q("users").where(name=evil)
    sql, params = q.to_sql()
    assert evil not in sql and params == [evil]
    assert q.execute(conn) == []
    assert Q("users").count(conn) == 6                                   # table intact
    assert Q("users").where(name__contains=evil).execute(conn) == []


@pytest.mark.parametrize("bad", ["name; DROP TABLE users", "name--", "a b", "", "1abc", "na'me", "users.name", "x" * 65, "na\nme"])
def test_malicious_identifiers_are_rejected_before_any_sql_exists(bad):
    for build in (lambda: Q(bad), lambda: Q("users").where(**{bad: 1}), lambda: Q("users").order_by(bad),
                  lambda: Q("users").order_by("-" + bad), lambda: Q("users").select(bad)):
        with pytest.raises(ValueError):
            build()


def test_column_allowlist():
    q = Q("users", columns=["name", "age"])
    q.where(age=1).order_by("name")
    for build in (lambda: q.where(password="x"), lambda: q.order_by("password"), lambda: q.select("password")):
        with pytest.raises(ValueError, match="unknown column"):
            build()


def test_bad_operators_and_values_rejected():
    for kw in ({"age__regex": 1}, {"age__in": "abc"}, {"age__in": 5}, {"age__isnull": 1}, {"name__contains": 5},
               {"age__gt": None}, {"age__in": list(range(501))}):
        with pytest.raises(ValueError):
            Q("users").where(**kw)


def test_failed_where_leaves_builder_unchanged():
    q = Q("users").where(age__gt=1)
    with pytest.raises(ValueError):
        q.where(city="Goa", bad__op=1)
    assert q.to_sql() == ("SELECT * FROM users WHERE age > ?", [1])


@pytest.mark.parametrize("bad", [-1, 1.5, "3", None, True])
def test_limit_and_offset_validation(bad):
    with pytest.raises(ValueError):
        Q("users").limit(bad)
    with pytest.raises(ValueError):
        Q("users").offset(bad)


def test_like_wildcards_in_user_input_are_literal(conn):
    assert [r["name"] for r in Q("users").where(name__contains="%").execute(conn)] == ["100%_sure"]
    assert [r["name"] for r in Q("users").where(name__contains="_").execute(conn)] == ["100%_sure"]
    assert [r["name"] for r in Q("users").where(name__startswith="100%").execute(conn)] == ["100%_sure"]
    assert Q("users").where(name__contains="A_i").execute(conn) == []        # '_' must not mean "any char"
    assert len(Q("users").where(name__contains="A").execute(conn)) >= 2


# ---------- execution ----------
def test_end_to_end_chain(conn):
    rows = Q("users").where(age__gt=25).order_by("-age").limit(2).execute(conn)
    assert [r["name"] for r in rows] == ["100%_sure", "Carol"]
    assert set(rows[0]) == {"id", "name", "age", "city", "created_at"}


def test_null_semantics(conn):
    assert [r["name"] for r in Q("users").where(city__isnull=True).execute(conn)] == ["Dave"]
    assert Q("users").where(city=None).count(conn) == 1
    assert Q("users").where(city__ne="Pune").count(conn) == 3                  # NULL city is not "!= Pune" in SQL; documented gotcha
    assert Q("users").where(age__in=[24, 45, 999]).count(conn) == 2
    assert Q("users").where(age__in=[]).count(conn) == 0


def test_count_ignores_order_limit_and_first(conn):
    q = Q("users").where(age__gt=25).order_by("age").limit(1)
    assert q.count(conn) == 5 and q.first(conn)["name"] == "Dave"
    assert Q("users").where(age__gt=999).first(conn) is None
    assert Q("users").select("name").where(name="Eve").execute(conn) == [{"name": "Eve"}]
    assert [r["id"] for r in Q("users").order_by("id").limit(2).offset(2).execute(conn)] == [3, 4]


def test_matches_a_python_filter_on_random_queries(conn):
    rng = random.Random(5)
    rows = [dict(id=i, name=rng.choice(["ann", "bob", "cat", "a_b", "50%"]), age=rng.choice([None, *range(10, 60, 3)]), city=rng.choice(["x", "y", None]))
            for i in range(300)]
    c = sqlite3.connect(":memory:")
    c.execute("CREATE TABLE t (id INTEGER, name TEXT, age INTEGER, city TEXT)")
    c.executemany("INSERT INTO t VALUES (:id,:name,:age,:city)", rows)
    preds = [
        ({"age__gt": 30}, lambda r: r["age"] is not None and r["age"] > 30),
        ({"age__lte": 25, "city": "x"}, lambda r: r["age"] is not None and r["age"] <= 25 and r["city"] == "x"),
        ({"name__contains": "%"}, lambda r: "%" in r["name"]),
        ({"name__startswith": "a"}, lambda r: r["name"].startswith("a")),
        ({"name__endswith": "b"}, lambda r: r["name"].endswith("b")),
        ({"city__isnull": True}, lambda r: r["city"] is None),
        ({"age__in": [13, 22, 40]}, lambda r: r["age"] in (13, 22, 40)),
    ]
    for kw, pred in preds:
        got = sorted(r["id"] for r in Q("t").where(**kw).execute(c))
        assert got == sorted(r["id"] for r in rows if pred(r)), kw


# ---------- mutability (the interview question) ----------
def test_builder_is_mutable_so_branching_needs_clone():
    base = Q("users").where(age__gt=20)
    shared = base.where(city="Pune")                                   # NOT a copy: same object
    assert shared is base and "city" in base.to_sql()[0]
    base2 = Q("users").where(age__gt=20)
    pune, goa = base2.clone().where(city="Pune"), base2.clone().where(city="Goa")
    assert pune.to_sql()[1] == [20, "Pune"] and goa.to_sql()[1] == [20, "Goa"] and base2.to_sql()[1] == [20]


def test_sharing_one_builder_across_threads_loses_isolation():
    """Demonstrates WHY a builder must not be shared: concurrent where() calls interleave into one list."""
    q = Q("users")
    def work(i): q.where(age__gt=i)
    ts = [threading.Thread(target=work, args=(i,)) for i in range(20)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert q.to_sql()[1] and len(q.to_sql()[1]) == 20          # every request's condition leaked into one shared query
