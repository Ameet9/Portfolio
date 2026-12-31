import random

import httpx
import pytest

import pagerunner as pr
from app import create_app


def seeded(n=250, ties=True, seed=1):
    db = pr.connect()
    rng = random.Random(seed)
    rows = [(rng.randrange(0, 40) if ties else i, f"t{i}") for i in range(n)]  # many equal timestamps on purpose
    db.executemany("INSERT INTO items (created_at, title) VALUES (?, ?)", rows)
    db.commit()
    return db


def walk(db, limit):
    out, cur = [], None
    while True:
        p = pr.page_by_cursor(db, limit, cur)
        out += [i["id"] for i in p["items"]]
        cur = p["next_cursor"]
        if cur is None:
            return out


@pytest.mark.parametrize("limit", [1, 7, 20, 100, 250, 251])
def test_walking_all_pages_returns_every_row_once_in_order(limit):
    db = seeded()
    expected = [r["id"] for r in db.execute("SELECT id FROM items ORDER BY created_at DESC, id DESC")]
    assert walk(db, limit) == expected


def test_ties_on_timestamp_do_not_skip_or_repeat():
    db = pr.connect()
    db.executemany("INSERT INTO items (created_at, title) VALUES (5, ?)", [(f"x{i}",) for i in range(10)])
    assert len(walk(db, 3)) == 10 and len(set(walk(db, 3))) == 10


def test_exact_multiple_has_no_phantom_empty_last_page():
    db = seeded(40)
    p1 = pr.page_by_cursor(db, 20)
    p2 = pr.page_by_cursor(db, 20, p1["next_cursor"])
    assert len(p2["items"]) == 20 and p2["next_cursor"] is None


def test_empty_table():
    assert pr.page_by_cursor(pr.connect(), 10) == {"items": [], "next_cursor": None}


def test_insert_during_pagination_does_not_shift_later_pages():
    db = seeded(60, ties=False)
    p1 = pr.page_by_cursor(db, 10)
    db.execute("INSERT INTO items (created_at, title) VALUES (1000000, 'new')")  # newest row appears at the top
    p2 = pr.page_by_cursor(db, 10, p1["next_cursor"])
    assert not set(i["id"] for i in p1["items"]) & set(i["id"] for i in p2["items"])  # no duplicates


def test_offset_pagination_shows_duplicates_after_insert_which_is_the_known_flaw():
    db = seeded(60, ties=False)
    p1 = pr.page_by_offset(db, 10, 0)
    db.execute("INSERT INTO items (created_at, title) VALUES (1000000, 'new')")
    p2 = pr.page_by_offset(db, 10, 10)
    assert set(i["id"] for i in p1["items"]) & set(i["id"] for i in p2["items"])


def test_limit_clamped_and_validated():
    db = seeded(300)
    assert len(pr.page_by_cursor(db, 10_000)["items"]) == pr.MAX_LIMIT
    assert len(pr.page_by_cursor(db)["items"]) == pr.DEFAULT_LIMIT
    for bad in (0, -3):
        with pytest.raises(ValueError):
            pr.page_by_cursor(db, bad)
    with pytest.raises(ValueError):
        pr.page_by_offset(db, 5, -1)


@pytest.mark.parametrize("cur", ["", "!!!", "bm90anNvbg", pr.encode_cursor(1, 2)[:-2], "WzEsICJ4Il0", "eyJhIjogMX0", "WzEsMl0x"])
def test_malformed_cursor_rejected(cur):
    with pytest.raises(pr.BadCursor):
        pr.page_by_cursor(seeded(5), 3, cur)


def test_cursor_roundtrip_and_type_strictness():
    assert pr.decode_cursor(pr.encode_cursor(123, 456)) == (123, 456)
    import base64
    for payload in (b"[true, 1]", b'["1", 2]', b"[1]", b"[1,2,3]", b"{}", b"null"):
        with pytest.raises(pr.BadCursor):
            pr.decode_cursor(base64.urlsafe_b64encode(payload).decode())


def test_sql_injection_in_cursor_is_inert():
    import base64
    db = seeded(5)
    evil = base64.urlsafe_b64encode(b'["1; DROP TABLE items; --", 2]').decode()
    with pytest.raises(pr.BadCursor):
        pr.page_by_cursor(db, 3, evil)
    assert db.execute("SELECT COUNT(*) FROM items").fetchone()[0] == 5


def test_query_uses_the_composite_index_not_a_full_sort():
    db = seeded(1000)
    plan = " ".join(r[3] for r in db.execute(
        "EXPLAIN QUERY PLAN SELECT id FROM items WHERE (created_at, id) < (5, 5) ORDER BY created_at DESC, id DESC LIMIT 21"))
    assert "idx_items_created_id" in plan and "TEMP B-TREE" not in plan


async def test_http_flow_and_errors():
    app = create_app(seeded(45))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        r = await c.get("/items", params={"limit": 20})
        assert r.status_code == 200 and len(r.json()["items"]) == 20
        r2 = await c.get("/items", params={"limit": 20, "cursor": r.json()["next_cursor"]})
        assert r2.status_code == 200 and r2.json()["items"][0]["id"] != r.json()["items"][0]["id"]
        assert (await c.get("/items", params={"cursor": "garbage"})).status_code == 400
        assert (await c.get("/items", params={"limit": 0})).status_code == 400
