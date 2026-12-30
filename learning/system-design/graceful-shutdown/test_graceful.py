import asyncio
import threading
import time

import httpx
import pytest

from app import create_app
from graceful import GracefulShutdown, InflightMiddleware
import harness


# ---------------- unit: the state machine, with a fake clock ----------------
class FakeTime:
    def __init__(self):
        self.t = 0.0
        self.log: list[tuple[str, float]] = []

    def clock(self):
        return self.t

    async def sleep(self, s):
        self.t += s
        await asyncio.sleep(0)


def machine(**kw):
    ft = FakeTime()
    return GracefulShutdown(sleep=ft.sleep, clock=ft.clock, **kw), ft


async def test_readiness_flips_before_anything_else_and_service_keeps_serving_during_the_delay():
    st, ft = machine(drain_delay=2.0)
    seen = {}
    async def sleeper(s):
        seen["ready_during_delay"] = st.ready              # observed while we are "waiting for routers"
        seen["stopped_yet"] = list(stopped)
        ft.t += s
    st.sleep = sleeper
    stopped = []
    await st.drain(lambda: stopped.append(1))
    assert seen["ready_during_delay"] is False and seen["stopped_yet"] == []
    assert stopped == [1] and st.outcome == "drained"


async def test_waits_for_inflight_to_reach_zero_then_stops():
    st, ft = machine(drain_delay=0.5, max_wait=10)
    st.inflight = 2
    stopped = []
    async def finish_work():
        await asyncio.sleep(0)
        for _ in range(5):
            await asyncio.sleep(0)
        st.inflight = 0
    t = asyncio.create_task(finish_work())
    async def sleeper(s):
        ft.t += s
        await asyncio.sleep(0)
    st.sleep = sleeper
    await st.drain(lambda: stopped.append(ft.t))
    await t
    assert st.outcome == "drained" and st.abandoned == 0 and len(stopped) == 1


async def test_gives_up_after_max_wait_on_a_stuck_request_and_reports_it():
    st, ft = machine(drain_delay=0.0, max_wait=3.0, poll=0.5)
    st.inflight = 1                                          # never finishes
    stopped = []
    await st.drain(lambda: stopped.append(1))
    assert st.outcome == "timeout" and st.abandoned == 1 and stopped == [1]
    assert 3.0 <= ft.t <= 3.6                                # bounded: did not wait forever


async def test_drain_is_idempotent_a_second_signal_does_not_restart_it():
    st, ft = machine(drain_delay=1.0)
    stopped = []
    r1 = await st.drain(lambda: stopped.append(1))
    t_after_first = ft.t
    r2 = await st.drain(lambda: stopped.append(2))
    assert (r1, r2) == ("drained", "drained") and stopped == [1] and ft.t == t_after_first


async def test_begin_schedules_exactly_one_drain():
    st, _ = machine(drain_delay=0.0)
    stopped = []
    st.begin(lambda: stopped.append(1)); st.begin(lambda: stopped.append(2))
    await st._task
    assert stopped == [1]


# ---------------- unit: the middleware and endpoints ----------------
def client(st, slow=0.05):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app(st, slow)), base_url="http://t")


async def test_inflight_counter_tracks_concurrent_requests_and_returns_to_zero():
    st = GracefulShutdown()
    async with client(st, 0.2) as c:
        tasks = [asyncio.create_task(c.get("/slow")) for _ in range(5)]
        await asyncio.sleep(0.05)
        assert st.inflight == 5
        assert all(r.status_code == 200 for r in await asyncio.gather(*tasks))
    assert st.inflight == 0


async def test_counter_is_decremented_even_when_the_handler_raises():
    st = GracefulShutdown()
    async def boom(scope, receive, send):
        raise RuntimeError("handler bug")
    mw = InflightMiddleware(boom, st)
    with pytest.raises(RuntimeError):
        await mw({"type": "http"}, None, None)
    assert st.inflight == 0


async def test_non_http_scopes_are_not_counted():
    st = GracefulShutdown()
    seen = []
    async def app(scope, receive, send):
        seen.append(st.inflight)
    await InflightMiddleware(app, st)({"type": "lifespan"}, None, None)
    assert seen == [0]


async def test_readiness_vs_liveness_while_draining():
    st = GracefulShutdown()
    async with client(st) as c:
        assert (await c.get("/healthz/ready")).status_code == 200
        st.ready = False; st.started_at = 1.0
        assert (await c.get("/healthz/ready")).status_code == 503       # stop sending me traffic
        assert (await c.get("/healthz/live")).status_code == 200        # but do NOT restart me
        r = await c.get("/slow")                                        # still serves
        assert r.status_code == 200 and r.headers["connection"] == "close"


# ---------------- integration: a real server process and a real termination signal ----------------
def get_in_thread(url, out, key):
    def run():
        try:
            out[key] = httpx.get(url, timeout=15).status_code
        except Exception as e:                                          # connection reset etc.
            out[key] = type(e).__name__
    t = threading.Thread(target=run); t.start(); return t


def test_REAL_graceful_server_finishes_the_in_flight_request_and_exits_zero():
    port = harness.free_port()
    p = harness.start(port, SLOW_S=1.5, DRAIN_DELAY=0.5, MAX_WAIT=5)
    out = {}
    t = get_in_thread(f"http://127.0.0.1:{port}/slow", out, "r")
    time.sleep(0.4)                                                    # request is in flight
    harness.terminate(p)
    time.sleep(0.2)
    r = httpx.get(f"http://127.0.0.1:{port}/healthz/ready", timeout=2)
    assert r.status_code == 503 and r.json()["inflight"] == 2           # not ready, yet still answering (the probe itself counts)
    t.join()
    assert p.wait(timeout=15) == 0
    assert out["r"] == 200
    assert "outcome=drained abandoned=0" in p.stdout.read()


def test_REAL_naive_server_drops_the_in_flight_request():
    port = harness.free_port()
    p = harness.start(port, SLOW_S=1.5, GRACEFUL=0)
    out = {}
    t = get_in_thread(f"http://127.0.0.1:{port}/slow", out, "r")
    time.sleep(0.4)
    harness.terminate(p)
    t.join()
    p.wait(timeout=10)
    assert out["r"] != 200                                              # cut off: RemoteProtocolError / ReadError


def test_REAL_stuck_request_is_abandoned_after_max_wait_not_waited_on_forever():
    port = harness.free_port()
    p = harness.start(port, SLOW_S=30, DRAIN_DELAY=0.1, MAX_WAIT=1)
    out = {}
    t = get_in_thread(f"http://127.0.0.1:{port}/slow", out, "r")
    time.sleep(0.3)
    t0 = time.time()
    harness.terminate(p)
    code = p.wait(timeout=20)
    elapsed = time.time() - t0
    t.join()
    assert code == 3 and elapsed < 8                                     # bounded (about max_wait), not the 30 s the request needs
    assert out["r"] != 200
    assert "abandoned=1" in p.stdout.read()
