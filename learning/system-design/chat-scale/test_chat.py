import asyncio
import json
import time

import pytest
import redis as redis_sync
import redis.asyncio as aioredis
from websockets.exceptions import ConnectionClosed
from websockets.sync.client import connect

from app import create_app
from chat import ChatError, ChatHub, MAX_TEXT, parse_client_frame, validate_join
from conftest import LiveServer, RunningRedis


def start_instance(name, redis_port, **hub_kw):
    hub = ChatHub(name, lambda: aioredis.Redis(host="127.0.0.1", port=redis_port), **hub_kw)
    return hub, LiveServer(create_app(hub)).start()


class Client:
    def __init__(self, port, room, user, **kw):
        self.ws = connect(f"ws://127.0.0.1:{port}/ws?room={room}&user={user}", open_timeout=5, **kw)
        self.hello = json.loads(self.ws.recv(timeout=3))

    def send(self, text):
        self.ws.send(json.dumps({"text": text}))

    def recv(self, timeout=3):
        return json.loads(self.ws.recv(timeout=timeout))

    def recv_all(self, quiet=0.4):
        out = []
        while True:
            try:
                out.append(json.loads(self.ws.recv(timeout=quiet)))
            except TimeoutError:
                return out

    def close(self):
        try: self.ws.close()
        except Exception: pass


@pytest.fixture
def cluster():
    r = RunningRedis().start(); items = []

    def make(name, **kw):
        hub, srv = start_instance(name, r.port, **kw); items.append(srv); return hub, srv
    yield r, make
    for s in items:
        s.stop()
    r.stop()


# ------------------------------------------------------------------ pure helpers
def test_validate_join():
    validate_join("lobby", "ameet_1")
    for room, user in (("", "a"), ("a b", "a"), ("a" * 65, "a"), ("r", ""), ("r", "a b"), ("r", "x" * 33), ("r", "<script>"), ("../x", "a"), ("r:1", "a")):
        with pytest.raises(ChatError):
            validate_join(room, user)


def test_parse_client_frame():
    assert parse_client_frame('{"text": "  hi  "}') == "hi"
    for bad in ("not json", "[]", "null", '{"text": 5}', '{"x": 1}', '{"text": "   "}', json.dumps({"text": "x" * (MAX_TEXT + 1)})):
        with pytest.raises(ChatError):
            parse_client_frame(bad)
    assert len(parse_client_frame(json.dumps({"text": "x" * MAX_TEXT}))) == MAX_TEXT


# ------------------------------------------------------------------ step 1 of the plan: the BROKEN version
def test_without_the_bus_users_on_different_instances_cannot_talk(cluster):
    r, make = cluster
    _, a = make("A", use_bus=False); _, b = make("B", use_bus=False)
    ca, cb = Client(a.port, "room", "alice"), Client(b.port, "room", "bob")
    try:
        ca.send("hello bob?")
        assert ca.recv()["text"] == "hello bob?"          # alice sees herself
        assert cb.recv_all() == []                          # bob never hears it: the WebSocket is pinned to another process
    finally:
        ca.close(); cb.close()


# ------------------------------------------------------------------ the fix
def test_messages_cross_instances_both_ways_with_no_echo_or_duplicates(cluster):
    r, make = cluster
    _, a = make("A"); _, b = make("B")
    ca, cb = Client(a.port, "room", "alice"), Client(b.port, "room", "bob")
    try:
        assert ca.hello["instance"] == "A" and cb.hello["instance"] == "B"
        ca.send("hi from A")
        m = cb.recv(); assert (m["user"], m["text"], m["origin"]) == ("alice", "hi from A", "A")
        own = ca.recv(); assert own["text"] == "hi from A"
        cb.send("hi from B")
        assert ca.recv()["text"] == "hi from B" and cb.recv()["text"] == "hi from B"
        assert ca.recv_all() == [] and cb.recv_all() == []     # nobody got anything twice
    finally:
        ca.close(); cb.close()


def test_same_instance_peers_get_local_delivery_once(cluster):
    r, make = cluster
    _, a = make("A"); _, b = make("B")
    c1, c2, c3 = Client(a.port, "room", "u1"), Client(a.port, "room", "u2"), Client(b.port, "room", "u3")
    try:
        c1.send("x")
        assert [c.recv()["text"] for c in (c1, c2, c3)] == ["x", "x", "x"]
        assert all(c.recv_all() == [] for c in (c1, c2, c3))
    finally:
        for c in (c1, c2, c3): c.close()


def test_rooms_are_isolated_and_instances_subscribe_only_to_rooms_they_host(cluster):
    r, make = cluster
    hub_a, a = make("A"); hub_b, b = make("B")
    r1a, r1b, r2b = Client(a.port, "r1", "a1"), Client(b.port, "r1", "b1"), Client(b.port, "r2", "b2")
    try:
        assert set(r.srv.channels) == {b"chat:room:r1", b"chat:room:r2"}
        assert r.srv.channels[b"chat:room:r2"] and len(r.srv.channels[b"chat:room:r2"]) == 1       # only B listens to r2
        r1a.send("secret for r1")
        assert r1b.recv()["text"] == "secret for r1" and r2b.recv_all() == []
        r2b.close(); time.sleep(0.4)
        assert b"chat:room:r2" not in r.srv.channels                                                 # unsubscribed when the last member left
    finally:
        for c in (r1a, r1b, r2b): c.close()


def test_order_of_messages_from_one_sender_is_preserved_across_instances(cluster):
    r, make = cluster
    _, a = make("A", burst=100); _, b = make("B")                      # default burst (20) would rate-limit a 30-message flood
    ca, cb = Client(a.port, "room", "alice"), Client(b.port, "room", "bob")
    try:
        for i in range(30): ca.send(f"m{i}")
        assert [cb.recv()["text"] for _ in range(30)] == [f"m{i}" for i in range(30)]
    finally:
        ca.close(); cb.close()


def test_a_late_joiner_does_not_get_history(cluster):
    r, make = cluster
    _, a = make("A"); _, b = make("B")
    ca = Client(a.port, "room", "alice"); ca.send("before"); ca.recv()
    cb = Client(b.port, "room", "bob")
    try:
        assert cb.recv_all() == []                                # Pub/Sub has no replay: documented trade-off vs a queue/stream
    finally:
        ca.close(); cb.close()


# ------------------------------------------------------------------ input validation, limits
def test_bad_join_is_closed_with_policy_violation(cluster):
    r, make = cluster
    _, a = make("A")
    for q in ("room=lobby&user=", "room=a%20b&user=x", "room=lobby&user=%3Cscript%3E"):
        with pytest.raises(ConnectionClosed) as ei:
            c = connect(f"ws://127.0.0.1:{a.port}/ws?{q}", open_timeout=5); c.recv(timeout=3)
        assert ei.value.rcvd.code == 1008


def test_bad_frames_get_error_replies_and_the_connection_survives(cluster):
    r, make = cluster
    _, a = make("A"); c = Client(a.port, "room", "alice")
    try:
        for raw in ("not json", '{"text": ""}', json.dumps({"text": "x" * (MAX_TEXT + 1)}), '{"nope": 1}'):
            c.ws.send(raw); assert c.recv()["type"] == "error"
        c.send("still alive"); assert c.recv()["text"] == "still alive"
    finally:
        c.close()


def test_rate_limit_per_connection(cluster):
    r, make = cluster
    hub, a = make("A", burst=3, rate_per_sec=0.01); c = Client(a.port, "room", "spammer")
    try:
        for i in range(6): c.send(f"s{i}")
        frames = [c.recv() for _ in range(6)]
        assert [f["type"] for f in frames] == ["message"] * 3 + ["error"] * 3 and "rate limit" in frames[-1]["text"]
        assert hub.stats["rate_limited"] == 3
    finally:
        c.close()


def test_server_full_is_refused(cluster):
    r, make = cluster
    _, a = make("A", max_connections=2)
    c1, c2 = Client(a.port, "room", "u1"), Client(a.port, "room", "u2")
    try:
        with pytest.raises(ConnectionClosed) as ei:
            c3 = connect(f"ws://127.0.0.1:{a.port}/ws?room=room&user=u3", open_timeout=5); c3.recv(timeout=3)
        assert ei.value.rcvd.code == 1008
    finally:
        c1.close(); c2.close()


def test_origin_allowlist_blocks_cross_site_websocket_hijacking():
    r = RunningRedis().start()
    hub = ChatHub("A", lambda: aioredis.Redis(host="127.0.0.1", port=r.port))
    srv = LiveServer(create_app(hub, allowed_origins=["https://good.example"])).start()
    try:
        with pytest.raises(Exception):
            c = connect(f"ws://127.0.0.1:{srv.port}/ws?room=r&user=u", open_timeout=5, origin="https://evil.example"); c.recv(timeout=2)
        ok = connect(f"ws://127.0.0.1:{srv.port}/ws?room=r&user=u", open_timeout=5, origin="https://good.example")
        assert json.loads(ok.recv(timeout=3))["type"] == "hello"; ok.close()
    finally:
        srv.stop(); r.stop()


def test_health_endpoint_reports_rooms_and_stats(cluster):
    import httpx
    r, make = cluster
    _, a = make("A"); c = Client(a.port, "room", "alice"); c.send("x"); c.recv()
    try:
        h = httpx.get(f"http://127.0.0.1:{a.port}/health").json()
        assert h["instance"] == "A" and h["rooms"] == {"room": 1} and h["published"] == 1 and h["local_delivered"] == 1
    finally:
        c.close()


# ------------------------------------------------------------------ resilience (the plan's step 4)
def test_killing_one_instance_leaves_the_other_working(cluster):
    r, make = cluster
    _, a = make("A"); _, b = make("B")
    ca, cb1, cb2 = Client(a.port, "room", "alice"), Client(b.port, "room", "bob"), Client(b.port, "room", "carol")
    try:
        a.stop(); time.sleep(0.3)
        cb1.send("anyone there?")
        assert cb1.recv()["text"] == "anyone there?" and cb2.recv()["text"] == "anyone there?"
    finally:
        for c in (ca, cb1, cb2): c.close()


def test_redis_outage_degrades_to_local_only_then_recovers(cluster):
    r, make = cluster
    hub_a, a = make("A"); hub_b, b = make("B")
    ca1, ca2, cb = Client(a.port, "room", "a1"), Client(a.port, "room", "a2"), Client(b.port, "room", "bob")
    try:
        r.stop()                                                   # the bus dies
        time.sleep(0.5)
        ca1.send("during outage")
        frames = [ca1.recv(), ca1.recv()]
        assert {f["type"] for f in frames} == {"message", "warn"}   # sender is told it was local only
        assert ca2.recv()["text"] == "during outage"               # same-instance peer still served
        assert cb.recv_all() == []                                 # other instance cannot be reached
        r2 = RunningRedis(r.port).start(); cluster_r = r2
        try:
            deadline = time.time() + 12; got = None
            while time.time() < deadline and got is None:
                ca1.send("after outage"); time.sleep(0.5)
                msgs = [m for m in cb.recv_all(0.3) if m.get("text") == "after outage"]
                got = msgs[0] if msgs else None
            assert got is not None and hub_a.stats["bus_reconnects"] >= 1
        finally:
            r2.stop()
    finally:
        for c in (ca1, ca2, cb): c.close()


def test_garbage_on_the_bus_is_counted_and_ignored(cluster):
    r, make = cluster
    hub_b, b = make("B"); cb = Client(b.port, "room", "bob")
    try:
        pub = redis_sync.Redis(host="127.0.0.1", port=r.port)
        for junk in (b"junk", b"{}", json.dumps({"type": "message", "room": "../x", "user": "u", "text": "t", "origin": "Z"}).encode(),
                     json.dumps({"type": "message", "room": "room", "user": "<b>", "text": "t", "origin": "Z"}).encode(),
                     json.dumps({"type": "message", "room": "room", "user": "ok", "text": 5, "origin": "Z"}).encode()):
            pub.publish("chat:room:room", junk)
        deadline = time.time() + 3
        while hub_b.stats["bad_bus_messages"] < 5 and time.time() < deadline: time.sleep(0.05)
        assert hub_b.stats["bad_bus_messages"] == 5 and cb.recv_all() == []
        pub.publish("chat:room:room", json.dumps({"type": "message", "id": "1", "room": "room", "user": "zed", "text": "legit", "origin": "Z"}))
        assert cb.recv()["text"] == "legit"
    finally:
        cb.close()


# ------------------------------------------------------------------ hub-level (no sockets): slow consumers
class FakeWs:
    def __init__(self, hang=False): self.sent, self.hang, self.closed = [], hang, False
    async def send_text(self, t):
        if self.hang: await asyncio.sleep(60)
        self.sent.append(json.loads(t))
    async def close(self): self.closed = True


def test_a_slow_consumer_is_dropped_and_does_not_block_the_room():
    async def go():
        hub = ChatHub("A", lambda: None, send_timeout=0.05, use_bus=False)
        fast, slow = FakeWs(), FakeWs(hang=True)
        cf, cs = await hub.join(fast, "room", "fast"), await hub.join(slow, "room", "slow")
        t = time.perf_counter()
        await hub.handle_text(cf, json.dumps({"text": "hello"}))
        elapsed = time.perf_counter() - t
        await asyncio.sleep(0.05)
        assert fast.sent and fast.sent[0]["text"] == "hello" and elapsed < 0.5      # room not held up by the stuck client
        assert slow.closed and hub.stats["dropped_slow"] == 1 and cs not in hub.rooms.get("room", set())
    asyncio.run(go())


def test_remote_messages_are_delivered_but_own_origin_is_skipped():
    async def go():
        hub = ChatHub("A", lambda: None, use_bus=False)
        w = FakeWs(); await hub.join(w, "room", "u")
        base = {"type": "message", "id": "1", "room": "room", "user": "zed", "text": "t"}
        await hub._on_bus_message(json.dumps({**base, "origin": "A"}))
        assert w.sent == []
        await hub._on_bus_message(json.dumps({**base, "origin": "B"}))
        assert [m["text"] for m in w.sent] == ["t"] and hub.stats["remote_delivered"] == 1
        await hub._on_bus_message(json.dumps({**base, "room": "other", "origin": "B"}))
        assert len(w.sent) == 1                                                # nobody in that room here
    asyncio.run(go())
