import threading

import httpx
import pytest
import redis

from app import create_app
from windowguard import (Decision, FixedWindowLimiter, MemoryStore, RedisStore, SlidingWindowCounter, client_key)


class Clock:
    def __init__(self, t=0.0):
        self.t = t

    def __call__(self):
        return self.t


def mk(cls, limit=100, window=60.0, t=0.0):
    clk = Clock(t)
    store = MemoryStore(clk)
    return cls(store, limit, window, clk), clk, store


def burst(lim, n, client="u"):
    return sum(lim.check(client).allowed for _ in range(n))


# --- the bug being reproduced -------------------------------------------------------------------------------

def test_fixed_window_allows_double_the_limit_across_a_boundary():
    lim, clk, _ = mk(FixedWindowLimiter, 100, 60)
    clk.t = 59.0
    first = burst(lim, 100)
    clk.t = 61.0  # two seconds later, but a new window
    second = burst(lim, 100)
    assert (first, second) == (100, 100)  # 200 requests in 2 seconds against a limit of 100/min


def test_sliding_window_counter_holds_the_line_across_the_same_boundary():
    lim, clk, _ = mk(SlidingWindowCounter, 100, 60)
    clk.t = 59.0
    first = burst(lim, 100)
    clk.t = 61.0
    second = burst(lim, 100)
    assert first == 100 and second < 10  # 61 s: previous window still weighs ~97% -> only ~3 more fit


# --- fixed window ---------------------------------------------------------------------------------------------

def test_fixed_window_counts_remaining_and_rejects_with_retry_after():
    lim, clk, _ = mk(FixedWindowLimiter, 3, 10)
    clk.t = 4.0
    ds = [lim.check("u") for _ in range(4)]
    assert [d.allowed for d in ds] == [True, True, True, False]
    assert [d.remaining for d in ds[:3]] == [2, 1, 0]
    assert ds[3].retry_after == pytest.approx(6.0)


def test_fixed_window_resets_at_the_boundary_and_clients_are_independent():
    lim, clk, _ = mk(FixedWindowLimiter, 1, 10)
    assert lim.check("a").allowed and not lim.check("a").allowed and lim.check("b").allowed
    clk.t = 10.0
    assert lim.check("a").allowed


def test_fixed_window_rejections_do_not_consume_quota():
    lim, clk, store = mk(FixedWindowLimiter, 2, 10)
    for _ in range(10):
        lim.check("u")
    assert store.get("fw:u:0") == 2  # DECR undid the rejected increments


def test_fixed_window_keys_expire():
    lim, clk, store = mk(FixedWindowLimiter, 5, 10)
    lim.check("u")
    clk.t = 100.0
    assert store.get("fw:u:0") == 0


# --- sliding window counter -------------------------------------------------------------------------------------

def test_estimate_formula_exactly():
    lim, clk, store = mk(SlidingWindowCounter, 100, 60)
    store.data["sw:u:0"] = 80   # previous window: 80 requests
    store.data["sw:u:1"] = 10   # current window: 10 so far
    clk.t = 60 + 15             # 25% into the window
    assert lim.estimate("u") == pytest.approx(80 * 0.75 + 10)
    clk.t = 60.0
    assert lim.estimate("u") == pytest.approx(90)  # start of window: previous counts in full
    assert lim.estimate("u", now=119.999) == pytest.approx(10, abs=0.01)  # end of window: previous counts for ~nothing


def test_requests_in_one_window_behave_like_a_plain_counter():
    lim, clk, _ = mk(SlidingWindowCounter, 5, 60)
    assert [lim.check("u").allowed for _ in range(7)] == [True] * 5 + [False] * 2


def test_idle_gap_longer_than_two_windows_forgets_everything():
    lim, clk, store = mk(SlidingWindowCounter, 5, 10)
    burst(lim, 5)
    clk.t = 100.0
    assert burst(lim, 5) == 5
    assert store.get("sw:u:0") == 0  # expired


def test_current_counter_outlives_the_next_window_because_it_becomes_the_previous():
    lim, clk, store = mk(SlidingWindowCounter, 5, 10)
    lim.check("u")
    clk.t = 15.0  # the next window: the old counter is "previous" and must still exist
    assert store.get("sw:u:0") == 1


def test_rejected_requests_are_not_counted():
    lim, clk, store = mk(SlidingWindowCounter, 2, 60)
    for _ in range(10):
        lim.check("u")
    assert store.get("sw:u:0") == 2


def test_remaining_never_negative_and_decreases():
    lim, clk, _ = mk(SlidingWindowCounter, 3, 60)
    rem = [lim.check("u").remaining for _ in range(5)]
    assert rem[:3] == [2, 1, 0] and all(r == 0 for r in rem[3:])


def test_retry_after_is_accurate_when_the_previous_window_is_the_blocker():
    lim, clk, _ = mk(SlidingWindowCounter, 10, 60)
    clk.t = 59.0
    burst(lim, 10)
    clk.t = 62.0
    d = lim.check("u")
    assert not d.allowed and 0 < d.retry_after < 60
    clk.t = 62.0 + d.retry_after - 0.01
    assert not lim.check("u").allowed       # a hair early: still blocked
    clk.t = 62.0 + d.retry_after + 0.01
    assert lim.check("u").allowed           # at the advertised time: allowed


def test_retry_after_when_this_window_is_full_is_the_next_boundary():
    lim, clk, _ = mk(SlidingWindowCounter, 3, 60)
    clk.t = 70.0
    burst(lim, 3)
    d = lim.check("u")
    assert not d.allowed and d.retry_after == pytest.approx(50.0)


@pytest.mark.parametrize("cls", [FixedWindowLimiter, SlidingWindowCounter])
@pytest.mark.parametrize("limit,window", [(0, 1), (-1, 1), (1, 0), (1, -5)])
def test_validation(cls, limit, window):
    with pytest.raises(ValueError):
        cls(MemoryStore(), limit, window)


def test_decision_is_immutable():
    with pytest.raises(Exception):
        Decision(True, 1, 0.0).allowed = False  # type: ignore[misc]


# --- identifying the caller ---------------------------------------------------------------------------------------

def test_client_key_header_validation_and_fallbacks():
    assert client_key({"x-client-id": "alice_1"}, "1.2.3.4") == "alice_1"
    assert client_key({}, "1.2.3.4") == "1.2.3.4"
    assert client_key({}, None) == "unknown"
    assert client_key({"x-client-id": "x" * 65}, "9.9.9.9") == "9.9.9.9"
    assert client_key({"x-client-id": "a:b"}, "9.9.9.9") == "9.9.9.9"       # ':' would let a client forge other keys
    assert client_key({"x-client-id": "  bob  "}, "9.9.9.9") == "bob"
    assert client_key({"x-client-id": "   "}, "9.9.9.9") == "9.9.9.9"


# --- against a real Redis client (talking to MiniRedis, not real Redis) ------------------------------------------------

def test_redis_store_roundtrip_and_ttl(redis_srv):
    store = RedisStore(redis.Redis(port=redis_srv.port))
    assert store.get("k") == 0 and store.incr("k") == 1 and store.incr("k") == 2 and store.decr("k") == 1
    store.expire("k", 100)
    assert store.get("k") == 1


def test_concurrent_requests_never_exceed_the_limit_with_incr_then_decr(redis_srv):
    store = RedisStore(redis.Redis(port=redis_srv.port, max_connections=64))
    lim = SlidingWindowCounter(store, 50, 3600.0, clock=lambda: 1_000_000.0 + 1800)
    allowed, lock, barrier = [], threading.Lock(), threading.Barrier(40)

    def worker():
        barrier.wait()
        got = sum(lim.check("shared").allowed for _ in range(5))
        with lock:
            allowed.append(got)

    ts = [threading.Thread(target=worker) for _ in range(40)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sum(allowed) <= 50           # never above the limit, even with 200 concurrent attempts
    assert sum(allowed) >= 40           # and the transient DECR window does not starve legitimate requests entirely


# --- the HTTP middleware ------------------------------------------------------------------------------------------------

async def test_http_429_with_retry_after_and_remaining_header():
    lim, clk, _ = mk(SlidingWindowCounter, 2, 60)
    app = create_app(lim)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        r1 = await c.get("/work", headers={"X-Client-Id": "alice"})
        await c.get("/work", headers={"X-Client-Id": "alice"})
        r3 = await c.get("/work", headers={"X-Client-Id": "alice"})
        other = await c.get("/work", headers={"X-Client-Id": "bob"})
    assert r1.status_code == 200 and r1.headers["x-ratelimit-remaining"] == "1"
    assert r3.status_code == 429 and int(r3.headers["retry-after"]) >= 1
    assert other.status_code == 200


class DeadStore:
    def __getattr__(self, name):
        def boom(*a, **k):
            raise ConnectionError("redis down")
        return boom


async def test_http_fails_open_or_closed_when_the_store_is_down():
    open_app = create_app(SlidingWindowCounter(DeadStore(), 1, 60), fail_open=True)
    closed_app = create_app(SlidingWindowCounter(DeadStore(), 1, 60), fail_open=False)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=open_app), base_url="http://t") as c:
        r = await c.get("/work")
        assert r.status_code == 200 and r.headers["x-ratelimit-degraded"] == "store-unavailable"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=closed_app), base_url="http://t") as c:
        assert (await c.get("/work")).status_code == 503


def test_remaining_rounds_down_so_it_never_promises_more_than_will_be_admitted():
    lim, clk, _ = mk(SlidingWindowCounter, 10, 60)
    clk.t = 59.0
    burst(lim, 10)
    clk.t = 75.0                      # prev weight 0.75 -> 7.5, +1 current = 8.5 used, 1.5 left
    d = lim.check("u")
    assert d.allowed and d.remaining == 1
    assert lim.check("u").allowed     # the promised one really is admitted
    assert not lim.check("u").allowed
