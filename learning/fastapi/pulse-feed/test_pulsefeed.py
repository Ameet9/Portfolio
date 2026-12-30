import asyncio
import socket
import threading
import time

import httpx
import pytest
import uvicorn

from app import create_app
from pulsefeed import HEARTBEAT, Event, EventBus, TooManySubscribers, format_event, parse_last_event_id


def arun(coro):
    return asyncio.run(coro)


async def take(agen, n, timeout=2):
    out = []
    for _ in range(n):
        out.append(await asyncio.wait_for(agen.__anext__(), timeout))
    return out


# ---------------------------------------------------------------- framing
def test_format_basic_and_multiline_and_named():
    assert format_event(Event(1, "hello")) == "id: 1\ndata: hello\n\n"
    assert format_event(Event(2, "a\nb\r\nc", "tick")) == "id: 2\nevent: tick\ndata: a\ndata: b\ndata: c\n\n"
    assert format_event(Event(3, "")) == "id: 3\ndata: \n\n"


def test_format_cannot_be_used_to_inject_fields_or_events():
    out = format_event(Event(4, "x\n\nid: 999\ndata: fake"))
    assert out.count("\n\n") == 1 and out.endswith("\n\n")          # still exactly one event terminator
    assert out == "id: 4\ndata: x\ndata: \ndata: id: 999\ndata: data: fake\n\n"      # injected "id:"/"data:" stay inside data lines
    assert all(l.startswith(("id: ", "data: ", "event: ")) for l in out.strip().split("\n") if l)
    for bad in ("a\nb", "a\rb", ""):
        with pytest.raises(ValueError):
            format_event(Event(1, "x", bad))


@pytest.mark.parametrize("raw,want", [("5", 5), (" 7 ", 7), ("0", 0), (None, None), ("", None), ("-1", None), ("abc", None),
                                      ("1.5", None), ("１２", None), ("9" * 40, None), ("5; DROP", None)])
def test_parse_last_event_id(raw, want):
    assert parse_last_event_id(raw) == want


# ---------------------------------------------------------------- bus
def test_publish_assigns_increasing_ids_and_validates():
    b = EventBus()
    assert [b.publish("a").id, b.publish("b").id] == [1, 2] and b.last_id == 2
    with pytest.raises(ValueError):
        b.publish("x" * 9000)
    with pytest.raises(ValueError):
        b.publish("x", "bad\nname")
    with pytest.raises(ValueError):
        b.publish("x", "")
    assert b.last_id == 2                                   # failed publishes burn no ids


def test_live_delivery_in_order_to_every_subscriber():
    async def go():
        b = EventBus()
        s1, s2 = b.stream(), b.stream()
        assert (await take(s1, 1)) == ["retry: 3000\n\n"] and (await take(s2, 1)) == ["retry: 3000\n\n"]
        assert b.subscriber_count == 2
        for i in range(3):
            b.publish(f"m{i}")
        for s in (s1, s2):
            got = await take(s, 3)
            assert got == [f"id: {i}\ndata: m{i - 1}\n\n" for i in (1, 2, 3)]
        await s1.aclose(); await s2.aclose()
        assert b.subscriber_count == 0
    arun(go())


def test_replay_after_last_event_id_then_live_with_no_gap_or_duplicate():
    async def go():
        b = EventBus()
        for i in range(5):
            b.publish(f"m{i}")                              # ids 1..5
        s = b.stream(last_id=2)
        chunks = await take(s, 4)
        assert chunks[0] == "retry: 3000\n\n"
        assert [c.split("\n")[0] for c in chunks[1:]] == ["id: 3", "id: 4", "id: 5"]
        b.publish("live")
        assert (await take(s, 1))[0].startswith("id: 6\n")
        await s.aclose()
    arun(go())


def test_resume_when_fully_caught_up_replays_nothing_and_no_resync():
    async def go():
        b = EventBus()
        b.publish("a")
        s = b.stream(last_id=1)
        assert (await take(s, 1)) == ["retry: 3000\n\n"]
        b.publish("b")
        assert (await take(s, 1))[0].startswith("id: 2")
        await s.aclose()
    arun(go())


def test_resume_older_than_history_gets_resync_notice_without_an_id():
    async def go():
        b = EventBus(history=3)
        for i in range(10):
            b.publish(f"m{i}")                              # keeps ids 8,9,10
        s = b.stream(last_id=2)
        chunks = await take(s, 5)
        assert chunks[1] == "event: resync\ndata: missed events 3..7; state may be stale\n\n"
        assert "id:" not in chunks[1]
        assert [c.split("\n")[0] for c in chunks[2:]] == ["id: 8", "id: 9", "id: 10"]
        await s.aclose()
    arun(go())


def test_resume_point_from_the_future_is_treated_as_caught_up():
    async def go():
        b = EventBus()
        b.publish("a")
        s = b.stream(last_id=999)                           # e.g. server restarted and ids reset
        assert (await take(s, 1)) == ["retry: 3000\n\n"]
        await s.aclose()
    arun(go())


def test_heartbeat_when_idle():
    async def go():
        b = EventBus()
        s = b.stream(heartbeat=0.05)
        assert (await take(s, 3)) == ["retry: 3000\n\n", HEARTBEAT, HEARTBEAT]
        await s.aclose()
    arun(go())


def test_disconnect_unsubscribes_even_when_cancelled_mid_wait():
    async def go():
        b = EventBus()

        async def consume():
            async for _ in b.stream(heartbeat=10):
                pass
        t = asyncio.create_task(consume())
        await asyncio.sleep(0.05)
        assert b.subscriber_count == 1
        t.cancel()
        with pytest.raises(asyncio.CancelledError):
            await t
        assert b.subscriber_count == 0
    arun(go())


def test_slow_consumer_is_dropped_and_memory_stays_bounded():
    async def go():
        b = EventBus(sub_queue=5)
        slow = b.stream()
        await take(slow, 1)                                 # subscribed, then never reads
        fast = b.stream()
        await take(fast, 1)
        got = []
        for i in range(20):
            b.publish(f"m{i}")
            got.append((await take(fast, 1))[0])            # fast keeps up
        assert len(got) == 20
        assert b.subscriber_count == 1                      # slow one was cut off
        # slow stream still delivers what it had queued, then ends cleanly
        rest = [c async for c in slow]
        assert len(rest) == 5 and rest[0].startswith("id: 1")
        await fast.aclose()
    arun(go())


def test_subscriber_cap():
    async def go():
        b = EventBus(max_subscribers=2)
        s = [b.stream(), b.stream()]
        for x in s:
            await take(x, 1)
        with pytest.raises(TooManySubscribers):
            await b.stream().__anext__()
        await s[0].aclose()
        extra = b.stream()
        await take(extra, 1)                                # a freed slot is reusable
        await extra.aclose(); await s[1].aclose()
    arun(go())


def test_history_is_bounded():
    b = EventBus(history=10)
    for i in range(1000):
        b.publish("x")
    assert len(b._history) == 10


# ---------------------------------------------------------------- HTTP, against a real uvicorn server
class Live:
    def __init__(self, **kw):
        self.app = create_app(token="s3cret", **kw)
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.server = uvicorn.Server(uvicorn.Config(self.app, host="127.0.0.1", port=self.port, log_level="error"))

    def __enter__(self):
        self.t = threading.Thread(target=self.server.run, daemon=True)
        self.t.start()
        for _ in range(100):
            try:
                httpx.get(self.url + "/healthz", timeout=0.2)
                break
            except Exception:
                time.sleep(0.05)
        return self

    def __exit__(self, *a):
        self.server.should_exit = True
        self.t.join(10)

    @property
    def url(self):
        return f"http://127.0.0.1:{self.port}"

    def post(self, data, event=None, token="s3cret"):
        return httpx.post(self.url + "/publish", json={"data": data, **({"event": event} if event else {})},
                          headers={"Authorization": f"Bearer {token}"})


def read_events(resp, n, timeout=5):
    """Collect n SSE blocks. The text iterator is created once per response and kept: breaking out of a fresh
    iter_text() generator would CLOSE the response (a mistake my first version of this helper made)."""
    it = getattr(resp, '_pf_iter', None)
    if it is None:
        it = resp._pf_iter = resp.iter_text()
        resp._pf_buf = ''
    blocks, deadline = [], time.time() + timeout
    while len(blocks) < n and time.time() < deadline:
        while '\n\n' in resp._pf_buf and len(blocks) < n:
            blk, resp._pf_buf = resp._pf_buf.split('\n\n', 1)
            blocks.append(blk)
        if len(blocks) >= n:
            break
        resp._pf_buf += next(it)
    return blocks


def test_http_headers_stream_and_publish_roundtrip():
    with Live() as lv:
        with httpx.stream("GET", lv.url + "/events", timeout=5) as r:
            assert r.status_code == 200
            assert r.headers["content-type"].startswith("text/event-stream")
            assert r.headers["cache-control"] == "no-cache"
            for _ in range(50):
                if lv.app.state.bus.subscriber_count == 1:
                    break
                time.sleep(0.02)
            assert lv.post("hello", "greet").status_code == 201
            assert lv.post("multi\nline").status_code == 201
            blocks = read_events(r, 3)
        assert blocks[0] == "retry: 3000"
        assert blocks[1] == "id: 1\nevent: greet\ndata: hello"
        assert blocks[2] == "id: 2\ndata: multi\ndata: line"


def test_http_reconnect_with_last_event_id_header_replays_missed_events():
    with Live() as lv:
        for i in range(4):
            lv.post(f"m{i}")
        with httpx.stream("GET", lv.url + "/events", headers={"Last-Event-ID": "2"}, timeout=5) as r:
            blocks = read_events(r, 3)
        assert [b.split("\n")[0] for b in blocks] == ["retry: 3000", "id: 3", "id: 4"]
        with httpx.stream("GET", lv.url + "/events", params={"lastEventId": "3"}, timeout=5) as r:      # query fallback
            assert [b.split("\n")[0] for b in read_events(r, 2)] == ["retry: 3000", "id: 4"]
        with httpx.stream("GET", lv.url + "/events", headers={"Last-Event-ID": "garbage"}, timeout=5) as r:
            assert read_events(r, 1) == ["retry: 3000"]       # junk header = fresh start, not an error


def test_http_heartbeat_over_the_wire():
    with Live(heartbeat=0.1) as lv:
        with httpx.stream("GET", lv.url + "/events", timeout=5) as r:
            blocks = read_events(r, 3)
        assert blocks[1:] == [": ping", ": ping"]


def test_http_disconnect_frees_the_subscriber():
    with Live() as lv:
        r = httpx.stream("GET", lv.url + "/events", timeout=5)
        resp = r.__enter__()
        read_events(resp, 1)
        assert lv.app.state.bus.subscriber_count == 1
        r.__exit__(None, None, None)                          # client goes away
        for _ in range(100):
            if lv.app.state.bus.subscriber_count == 0:
                break
            lv.post("poke")                                    # the server notices a dead socket when it writes
            time.sleep(0.05)
        assert lv.app.state.bus.subscriber_count == 0


def test_http_publish_requires_the_token_and_validates_input():
    with Live() as lv:
        assert lv.post("x", token="wrong").status_code == 401
        assert httpx.post(lv.url + "/publish", json={"data": "x"}).status_code == 401
        assert lv.post("x", token="s3cre").status_code == 401   # near miss
        assert lv.post("", None).status_code == 422
        assert lv.post("x" * 9000).status_code == 422
        assert lv.post("x", "bad name\nx").status_code == 422
        assert lv.app.state.bus.last_id == 0                  # nothing got through
        assert lv.post("ok").status_code == 201


def test_http_subscriber_cap_returns_503():
    from pulsefeed import EventBus
    with Live(bus=EventBus(max_subscribers=1)) as lv:
        with httpx.stream("GET", lv.url + "/events", timeout=5) as r1:
            read_events(r1, 1)
            r2 = httpx.get(lv.url + "/events", timeout=5)
            assert r2.status_code == 503


def test_http_page_uses_textcontent_not_innerhtml():
    with Live() as lv:
        page = httpx.get(lv.url + "/").text
        assert "EventSource" in page and "textContent" in page and "innerHTML" not in page


def test_create_app_refuses_to_start_without_a_token(monkeypatch):
    monkeypatch.delenv("PULSE_TOKEN", raising=False)
    with pytest.raises(RuntimeError):
        create_app()
