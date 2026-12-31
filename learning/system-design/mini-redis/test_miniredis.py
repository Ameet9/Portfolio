import asyncio
import socket
import threading
import time

import pytest

from miniredis import MAX_ARGS, MAX_BULK, MiniRedisServer, ProtocolError, Store, parse_command


class Clock:
    def __init__(self): self.t = 1000.0
    def __call__(self): return self.t


def cmd(*parts):
    return b"*%d\r\n" % len(parts) + b"".join(b"$%d\r\n%s\r\n" % (len(p), p) for p in parts)


# ------------------------------------------------------------------ parser
def test_parse_array_command():
    assert parse_command(cmd(b"SET", b"k", b"v")) == ([b"SET", b"k", b"v"], len(cmd(b"SET", b"k", b"v")))


def test_parse_binary_safe_values_with_crlf_inside():
    raw = cmd(b"SET", b"k", b"a\r\nb\x00c")
    assert parse_command(raw)[0] == [b"SET", b"k", b"a\r\nb\x00c"]


def test_parse_incomplete_at_every_split_point_then_complete():
    raw = cmd(b"SET", b"key", b"value")
    for i in range(len(raw)):
        assert parse_command(raw[:i]) == (None, 0), i
    assert parse_command(raw)[0] == [b"SET", b"key", b"value"]


def test_parse_pipelined_leaves_remainder():
    a, b = cmd(b"PING"), cmd(b"GET", b"x")
    args, used = parse_command(a + b)
    assert args == [b"PING"] and used == len(a)
    assert parse_command((a + b)[used:])[0] == [b"GET", b"x"]


def test_parse_inline_commands():
    assert parse_command(b"PING\r\n") == ([b"PING"], 6)
    assert parse_command(b"SET a  b\n")[0] == [b"SET", b"a", b"b"]
    assert parse_command(b"PIN") == (None, 0)


@pytest.mark.parametrize("raw", [
    b"*abc\r\n", b"*1\r\n:5\r\n", b"*1\r\n$x\r\n", b"*1\r\n$-5\r\n", b"*1\r\n$3\r\nabcXY",
    b"*%d\r\n" % (MAX_ARGS + 1), b"*1\r\n$%d\r\n" % (MAX_BULK + 1),
])
def test_parse_rejects_malformed_or_oversized(raw):
    with pytest.raises(ProtocolError):
        parse_command(raw)


def test_parse_rejects_endless_line_without_newline():
    with pytest.raises(ProtocolError):
        parse_command(b"A" * 70_000)
    with pytest.raises(ProtocolError):
        parse_command(b"*" + b"1" * 70_000)


def test_parse_empty_array_and_empty_inline():
    assert parse_command(b"*0\r\n") == ([], 4)
    assert parse_command(b"\r\n") == ([], 2)


# ------------------------------------------------------------------ store (fake clock, no network)
def mk():
    c = Clock()
    return Store(clock=c), c


def run(s, *a):
    return s.execute(list(a))


def test_basic_commands_and_replies():
    s, _ = mk()
    assert run(s, b"PING") == b"+PONG\r\n"
    assert run(s, b"ping", b"hi") == b"$2\r\nhi\r\n"
    assert run(s, b"ECHO", b"x") == b"$1\r\nx\r\n"
    assert run(s, b"GET", b"k") == b"$-1\r\n"
    assert run(s, b"SET", b"k", b"v") == b"+OK\r\n"
    assert run(s, b"get", b"k") == b"$1\r\nv\r\n"
    assert run(s, b"DEL", b"k", b"nope") == b":1\r\n"
    assert run(s, b"GET", b"k") == b"$-1\r\n"


def test_unknown_command_and_arity_errors():
    s, _ = mk()
    assert run(s, b"FLY").startswith(b"-ERR unknown command")
    assert run(s, b"GET").startswith(b"-ERR wrong number of arguments")
    assert run(s, b"GET", b"a", b"b").startswith(b"-ERR wrong number")
    assert run(s, b"SET", b"a").startswith(b"-ERR wrong number")
    assert run(s, b"__class__").startswith(b"-ERR unknown")          # no attribute-lookup tricks
    assert run(s, b"set_", b"a", b"b").startswith(b"-ERR unknown")


def test_error_replies_cannot_inject_extra_lines():
    s, _ = mk()
    r = run(s, b"EV\r\n+OK")
    assert r.startswith(b"-") and r.endswith(b"\r\n")
    assert b"\r" not in r[:-2] and b"\n" not in r[:-2]      # a single reply line, nothing smuggled in


def test_set_options_nx_xx_ex_px():
    s, c = mk()
    assert run(s, b"SET", b"k", b"1", b"NX") == b"+OK\r\n"
    assert run(s, b"SET", b"k", b"2", b"NX") == b"$-1\r\n"
    assert run(s, b"GET", b"k") == b"$1\r\n1\r\n"
    assert run(s, b"SET", b"z", b"1", b"XX") == b"$-1\r\n"
    assert run(s, b"SET", b"k", b"3", b"xx") == b"+OK\r\n"
    assert run(s, b"SET", b"t", b"v", b"EX", b"10") == b"+OK\r\n"
    assert run(s, b"TTL", b"t") == b":10\r\n"
    assert run(s, b"SET", b"p", b"v", b"PX", b"1500") == b"+OK\r\n"
    assert run(s, b"PTTL", b"p") == b":1500\r\n"
    assert run(s, b"TTL", b"p") == b":2\r\n"                 # rounds up like Redis


@pytest.mark.parametrize("args", [
    [b"k", b"v", b"EX"], [b"k", b"v", b"EX", b"abc"], [b"k", b"v", b"EX", b"0"], [b"k", b"v", b"EX", b"-5"],
    [b"k", b"v", b"NX", b"XX"], [b"k", b"v", b"BOGUS"], [b"k", b"v", b"EX", b"1", b"PX", b"5"],
    [b"k", b"v", b"EX", b"99999999999999999999"],
])
def test_set_syntax_errors_leave_store_untouched(args):
    s, _ = mk()
    assert run(s, b"SET", *args).startswith(b"-ERR")
    assert run(s, b"DBSIZE") == b":0\r\n"


def test_lazy_expiry_on_every_read_path():
    s, c = mk()
    for k in (b"a", b"b", b"c", b"d"):
        run(s, b"SET", k, b"v", b"EX", b"5")
    c.t += 5                                                   # deadline is inclusive: expired exactly at t+5
    assert run(s, b"GET", b"a") == b"$-1\r\n"
    assert run(s, b"EXISTS", b"b") == b":0\r\n"
    assert run(s, b"TTL", b"c") == b":-2\r\n"
    assert run(s, b"DEL", b"d") == b":0\r\n"
    assert s.lazy_expired == 4 and not s.data and not s.expires


def test_key_alive_just_before_deadline():
    s, c = mk()
    run(s, b"SET", b"k", b"v", b"EX", b"5")
    c.t += 4.999
    assert run(s, b"GET", b"k") == b"$1\r\nv\r\n"


def test_expire_ttl_persist_semantics():
    s, c = mk()
    assert run(s, b"EXPIRE", b"nokey", b"10") == b":0\r\n"
    run(s, b"SET", b"k", b"v")
    assert run(s, b"TTL", b"k") == b":-1\r\n"
    assert run(s, b"EXPIRE", b"k", b"10") == b":1\r\n"
    assert run(s, b"PERSIST", b"k") == b":1\r\n" and run(s, b"PERSIST", b"k") == b":0\r\n"
    assert run(s, b"TTL", b"k") == b":-1\r\n"
    assert run(s, b"EXPIRE", b"k", b"0") == b":1\r\n"          # non-positive TTL deletes immediately
    assert run(s, b"GET", b"k") == b"$-1\r\n"
    assert run(s, b"EXPIRE", b"k", b"x").startswith(b"-ERR value is not an integer")


def test_plain_set_clears_previous_ttl():
    s, _ = mk()
    run(s, b"SET", b"k", b"v", b"EX", b"5")
    run(s, b"SET", b"k", b"w")
    assert run(s, b"TTL", b"k") == b":-1\r\n"


def test_set_nx_succeeds_on_an_expired_key():
    s, c = mk()
    run(s, b"SET", b"lock", b"A", b"NX", b"EX", b"8")
    assert run(s, b"SET", b"lock", b"B", b"NX", b"EX", b"8") == b"$-1\r\n"
    c.t += 8
    assert run(s, b"SET", b"lock", b"B", b"NX", b"EX", b"8") == b"+OK\r\n"
    assert run(s, b"GET", b"lock") == b"$1\r\nB\r\n"


def test_active_expiry_removes_keys_nobody_reads():
    s, c = mk()
    for i in range(200):
        run(s, b"SET", b"e%d" % i, b"v", b"EX", b"1")
    for i in range(20):
        run(s, b"SET", b"keep%d" % i, b"v", b"EX", b"1000")
    run(s, b"SET", b"forever", b"v")
    c.t += 2
    removed = 0
    for _ in range(100):                                       # sampling is random: converge over several cycles
        n = s.active_expire_cycle()
        removed += n
        if n == 0 and len(s.expires) == 20:
            break
    assert removed == 200 and s.active_expired == 200 and s.lazy_expired == 0
    assert len(s.data) == 21 and len(s.expires) == 20


def test_one_active_cycle_keeps_going_while_many_keys_are_expired():
    c = Clock()
    import random
    s = Store(clock=c, rng=random.Random(7))
    for i in range(400):
        run(s, b"SET", b"e%d" % i, b"v", b"EX", b"1")
    c.t += 2
    assert s.active_expire_cycle() > 100                     # one round samples only 20; the loop must repeat


def test_active_expiry_stops_when_few_are_expired():
    s, c = mk()
    for i in range(100):
        run(s, b"SET", b"k%d" % i, b"v", b"EX", b"100")
    run(s, b"SET", b"x", b"v", b"EX", b"1")
    c.t += 2
    assert s.active_expire_cycle(sample=20, max_rounds=1) in (0, 1)
    assert s.active_expire_cycle() >= 0


def test_incr_decr_incrby():
    s, _ = mk()
    assert run(s, b"INCR", b"n") == b":1\r\n"
    assert run(s, b"INCRBY", b"n", b"41") == b":42\r\n"
    assert run(s, b"DECR", b"n") == b":41\r\n"
    run(s, b"SET", b"s", b"abc")
    assert run(s, b"INCR", b"s").startswith(b"-ERR value is not an integer")
    run(s, b"SET", b"big", str(2 ** 63 - 1).encode())
    assert run(s, b"INCR", b"big").startswith(b"-ERR increment or decrement would overflow")
    assert run(s, b"GET", b"big") == b"$19\r\n9223372036854775807\r\n"


def test_incr_keeps_ttl():
    s, _ = mk()
    run(s, b"SET", b"n", b"1", b"EX", b"50")
    run(s, b"INCR", b"n")
    assert run(s, b"TTL", b"n") == b":50\r\n"


RELEASE = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end'


def test_eval_release_script_deletes_only_on_matching_token():
    s, c = mk()
    run(s, b'SET', b'lock', b'tokA', b'NX', b'PX', b'5000')
    assert run(s, b'EVAL', RELEASE.encode(), b'1', b'lock', b'tokB') == b':0\r\n'    # wrong token: nothing deleted
    assert run(s, b'GET', b'lock') == b'$4\r\ntokA\r\n'
    assert run(s, b'EVAL', b'  ' + RELEASE.encode().replace(b' ', b'  ') + b'\n', b'1', b'lock', b'tokA') == b':1\r\n'   # whitespace-insensitive
    assert run(s, b'EXISTS', b'lock') == b':0\r\n'
    assert run(s, b'EVAL', RELEASE.encode(), b'1', b'lock', b'tokA') == b':0\r\n'      # already gone
    run(s, b'SET', b'lock', b'tokA', b'PX', b'1000'); c.t += 2
    assert run(s, b'EVAL', RELEASE.encode(), b'1', b'lock', b'tokA') == b':0\r\n'      # expired counts as gone


def test_eval_refuses_arbitrary_scripts_and_bad_arity():
    s, _ = mk()
    assert run(s, b'EVAL', b'return 1', b'0').startswith(b'-ERR scripting is not supported')
    assert run(s, b'EVAL', RELEASE.encode(), b'2', b'a', b'b').startswith(b'-ERR the release script')
    assert run(s, b'EVAL', RELEASE.encode(), b'1', b'a').startswith(b'-ERR the release script')
    assert run(s, b'EVAL', b'x').startswith(b'-ERR wrong number')


def test_keys_pattern_exists_dbsize_flushall():
    s, c = mk()
    run(s, b"SET", b"user:1", b"a"); run(s, b"SET", b"user:2", b"b"); run(s, b"SET", b"other", b"c", b"EX", b"1")
    assert run(s, b"KEYS", b"user:*") == b"*2\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n"
    assert run(s, b"EXISTS", b"user:1", b"user:1", b"nope") == b":2\r\n"
    assert run(s, b"DBSIZE") == b":3\r\n"
    c.t += 1
    assert run(s, b"DBSIZE") == b":2\r\n"
    assert run(s, b"FLUSHALL") == b"+OK\r\n" and run(s, b"DBSIZE") == b":0\r\n"


# ------------------------------------------------------------------ real server over TCP
class Running:
    def __init__(self, **kw):
        self.kw = kw
        self.ready = threading.Event()

    def __enter__(self):
        def main():
            self.loop = asyncio.new_event_loop()
            asyncio.set_event_loop(self.loop)
            self.srv = MiniRedisServer(**self.kw)
            self.loop.run_until_complete(self.srv.start())
            self.ready.set()
            self.loop.run_forever()
        self.t = threading.Thread(target=main, daemon=True)
        self.t.start()
        assert self.ready.wait(5)
        return self.srv

    def __exit__(self, *a):
        asyncio.run_coroutine_threadsafe(self.srv.stop(), self.loop).result(5)
        self.loop.call_soon_threadsafe(self.loop.stop)
        self.t.join(5)


def recv_until(sock, n, timeout=3):
    sock.settimeout(timeout)
    out = b""
    while len(out) < n:
        chunk = sock.recv(4096)
        if not chunk:
            break
        out += chunk
    return out


def test_tcp_ping_set_get_with_split_writes():
    with Running() as srv:
        s = socket.create_connection(("127.0.0.1", srv.port))
        raw = cmd(b"SET", b"hello", b"world") + cmd(b"GET", b"hello")
        for i in range(0, len(raw), 3):                      # dribble 3 bytes at a time
            s.sendall(raw[i:i + 3])
            time.sleep(0.001)
        assert recv_until(s, len(b"+OK\r\n$5\r\nworld\r\n")) == b"+OK\r\n$5\r\nworld\r\n"
        s.close()


def test_tcp_pipelining_returns_replies_in_order():
    with Running() as srv:
        s = socket.create_connection(("127.0.0.1", srv.port))
        s.sendall(b"".join(cmd(b"INCR", b"n") for _ in range(500)))
        want = b"".join(b":%d\r\n" % i for i in range(1, 501))
        assert recv_until(s, len(want)) == want
        s.close()


def test_tcp_inline_command_like_telnet():
    with Running() as srv:
        s = socket.create_connection(("127.0.0.1", srv.port))
        s.sendall(b"PING\r\n")
        assert recv_until(s, 7) == b"+PONG\r\n"
        s.close()


def test_tcp_protocol_error_gets_error_reply_then_close():
    with Running() as srv:
        s = socket.create_connection(("127.0.0.1", srv.port))
        s.sendall(b"*1\r\n:5\r\n")
        r = recv_until(s, 5)
        assert r.startswith(b"-ERR Protocol error")
        s.settimeout(2)
        assert s.recv(10) == b""                              # server closed
        s.close()
        s2 = socket.create_connection(("127.0.0.1", srv.port))   # server still healthy
        s2.sendall(cmd(b"PING"))
        assert recv_until(s2, 7) == b"+PONG\r\n"
        s2.close()


def test_tcp_good_replies_before_a_bad_command_are_still_delivered():
    with Running() as srv:
        s = socket.create_connection(("127.0.0.1", srv.port))
        s.sendall(cmd(b"PING") + b"*x\r\n")
        r = recv_until(s, 100, timeout=1)
        assert r.startswith(b"+PONG\r\n-ERR Protocol error")
        s.close()


def test_tcp_quit_closes():
    with Running() as srv:
        s = socket.create_connection(("127.0.0.1", srv.port))
        s.sendall(cmd(b"QUIT"))
        assert recv_until(s, 5) == b"+OK\r\n"
        s.settimeout(2)
        assert s.recv(10) == b""


def test_tcp_many_concurrent_clients_incr_is_exact():
    with Running() as srv:
        def worker():
            s = socket.create_connection(("127.0.0.1", srv.port))
            for _ in range(100):
                s.sendall(cmd(b"INCR", b"counter"))
                recv_until(s, 2)
            s.close()
        ts = [threading.Thread(target=worker) for _ in range(20)]
        [t.start() for t in ts]; [t.join(20) for t in ts]
        s = socket.create_connection(("127.0.0.1", srv.port))
        s.sendall(cmd(b"GET", b"counter"))
        assert recv_until(s, len(b"$4\r\n2000\r\n")) == b"$4\r\n2000\r\n"
        s.close()


def test_tcp_active_expiry_runs_in_the_background():
    with Running(active_interval=0.02) as srv:
        for i in range(50):
            srv.store.execute([b"SET", b"k%d" % i, b"v", b"PX", b"30"])
        time.sleep(0.5)
        assert len(srv.store.data) == 0 and srv.store.active_expired == 50 and srv.store.lazy_expired == 0


def test_tcp_connection_count_returns_to_zero():
    with Running() as srv:
        socks = [socket.create_connection(("127.0.0.1", srv.port)) for _ in range(5)]
        for s in socks:
            s.sendall(cmd(b"PING")); recv_until(s, 7)
        assert srv.connections == 5
        [s.close() for s in socks]
        time.sleep(0.3)
        assert srv.connections == 0


def test_server_binds_loopback_only_by_default():
    with Running() as srv:
        assert srv.host == "127.0.0.1"


# ------------------------------------------------------------------ compatibility with the official client
redis = pytest.importorskip("redis")


def test_official_redis_py_client_works_against_it():
    with Running() as srv:
        r = redis.Redis(port=srv.port, decode_responses=True, socket_timeout=3)
        assert r.ping() is True
        assert r.set("a", "1") is True
        assert r.get("a") == "1"
        assert r.set("a", "2", nx=True) is None
        assert r.set("t", "x", ex=100) is True
        assert 99 <= r.ttl("t") <= 100
        assert r.incr("n") == 1 and r.incrby("n", 9) == 10
        assert r.exists("a", "t", "zzz") == 2
        assert r.delete("a", "t") == 2
        assert r.get("a") is None
        assert r.expire("n", 100) is True
        assert sorted(r.keys("*")) == ["n"]
        pipe = r.pipeline(transaction=False)      # MULTI/EXEC is not implemented
        pipe.set("p1", "x"); pipe.set("p2", "y"); pipe.get("p1")
        assert pipe.execute() == [True, True, "x"]
        r.close()


def test_official_client_distributed_lock_pattern_works():
    # the CronLock primitive: SET key value NX EX seconds
    with Running() as srv:
        r = redis.Redis(port=srv.port, socket_timeout=3)
        assert r.set("cronlock:report", "replica-1", nx=True, ex=8) is True
        assert r.set("cronlock:report", "replica-2", nx=True, ex=8) is None
        assert r.get("cronlock:report") == b"replica-1"
        r.close()


# ------------------------------------------------------------------ pub/sub
def _conn(srv):
    return socket.create_connection(("127.0.0.1", srv.port))


def _sub_ack(ch, n):
    return b"*3\r\n$9\r\nsubscribe\r\n$%d\r\n%s\r\n:%d\r\n" % (len(ch), ch, n)


def _msg(ch, payload):
    return b"*3\r\n$7\r\nmessage\r\n$%d\r\n%s\r\n$%d\r\n%s\r\n" % (len(ch), ch, len(payload), payload)


def test_pubsub_subscribe_ack_publish_count_and_delivery():
    with Running() as srv:
        sub, pub = _conn(srv), _conn(srv)
        sub.sendall(cmd(b"SUBSCRIBE", b"news"))
        assert recv_until(sub, len(_sub_ack(b"news", 1))) == _sub_ack(b"news", 1)
        pub.sendall(cmd(b"PUBLISH", b"news", b"hello"))
        assert recv_until(pub, 4) == b":1\r\n"
        assert recv_until(sub, len(_msg(b"news", b"hello"))) == _msg(b"news", b"hello")
        pub.sendall(cmd(b"PUBLISH", b"other", b"x")); assert recv_until(pub, 4) == b":0\r\n"     # nobody listening
        sub.close(); pub.close()


def test_pubsub_fanout_to_many_subscribers_and_binary_safe_payload():
    with Running() as srv:
        subs = [_conn(srv) for _ in range(5)]
        for s in subs:
            s.sendall(cmd(b"SUBSCRIBE", b"c")); recv_until(s, len(_sub_ack(b"c", 1)))
        pub = _conn(srv); payload = b"a\r\nb\x00\xff"
        pub.sendall(cmd(b"PUBLISH", b"c", payload)); assert recv_until(pub, 4) == b":5\r\n"
        for s in subs:
            assert recv_until(s, len(_msg(b"c", payload))) == _msg(b"c", payload)
        for s in subs + [pub]: s.close()


def test_pubsub_messages_arrive_in_publish_order():
    with Running() as srv:
        sub, pub = _conn(srv), _conn(srv)
        sub.sendall(cmd(b"SUBSCRIBE", b"c")); recv_until(sub, len(_sub_ack(b"c", 1)))
        pub.sendall(b"".join(cmd(b"PUBLISH", b"c", b"m%d" % i) for i in range(50)))
        want = b"".join(_msg(b"c", b"m%d" % i) for i in range(50))
        assert recv_until(sub, len(want)) == want
        sub.close(); pub.close()


def test_pubsub_multi_channel_subscribe_counts_and_unsubscribe():
    with Running() as srv:
        sub, pub = _conn(srv), _conn(srv)
        sub.sendall(cmd(b"SUBSCRIBE", b"a", b"b"))
        assert recv_until(sub, len(_sub_ack(b"a", 1) + _sub_ack(b"b", 2))) == _sub_ack(b"a", 1) + _sub_ack(b"b", 2)
        sub.sendall(cmd(b"UNSUBSCRIBE", b"a"))
        un = b"*3\r\n$11\r\nunsubscribe\r\n$1\r\na\r\n:1\r\n"
        assert recv_until(sub, len(un)) == un                  # count drops to 1 (still on b)
        pub.sendall(cmd(b"PUBLISH", b"a", b"x")); assert recv_until(pub, 4) == b":0\r\n"
        pub.sendall(cmd(b"PUBLISH", b"b", b"y")); assert recv_until(pub, 4) == b":1\r\n"
        assert recv_until(sub, len(_msg(b"b", b"y"))) == _msg(b"b", b"y")
        sub.close(); pub.close()


def test_pubsub_subscribed_connection_is_restricted_like_resp2():
    with Running() as srv:
        s = _conn(srv)
        s.sendall(cmd(b"SUBSCRIBE", b"c")); recv_until(s, len(_sub_ack(b"c", 1)))
        s.sendall(cmd(b"GET", b"k")); r = recv_until(s, 20)
        assert r.startswith(b"-ERR Can't execute 'get'")
        s.sendall(cmd(b"PUBLISH", b"c", b"x")); assert recv_until(s, 20).startswith(b"-ERR Can't execute 'publish'")
        s.sendall(cmd(b"PING")); assert recv_until(s, len(b"*2\r\n$4\r\npong\r\n$0\r\n\r\n")) == b"*2\r\n$4\r\npong\r\n$0\r\n\r\n"
        s.close()


def test_pubsub_disconnect_cleans_registry_and_publish_counts_only_live_subscribers():
    with Running() as srv:
        s, pub = _conn(srv), _conn(srv)
        s.sendall(cmd(b"SUBSCRIBE", b"c")); recv_until(s, len(_sub_ack(b"c", 1)))
        assert b"c" in srv.channels
        s.close(); time.sleep(0.2)
        assert b"c" not in srv.channels
        pub.sendall(cmd(b"PUBLISH", b"c", b"x")); assert recv_until(pub, 4) == b":0\r\n"
        pub.close()


def test_pubsub_publish_arity_and_subscribe_arity_errors():
    with Running() as srv:
        s = _conn(srv)
        s.sendall(cmd(b"PUBLISH", b"onlychannel")); assert recv_until(s, 10).startswith(b"-ERR wrong number")
        s.sendall(cmd(b"SUBSCRIBE")); assert recv_until(s, 10).startswith(b"-ERR wrong number")
        s.close()


def test_pubsub_slow_subscriber_is_dropped_instead_of_buffering_forever(monkeypatch):
    import miniredis
    monkeypatch.setattr(miniredis, "MAX_SUBSCRIBER_BACKLOG", 100_000)
    with Running() as srv:
        slow = _conn(srv); slow.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 4096)
        slow.sendall(cmd(b"SUBSCRIBE", b"c")); recv_until(slow, len(_sub_ack(b"c", 1)))
        pub = _conn(srv); big = b"x" * 50_000
        for _ in range(400):                                  # the slow client never reads
            pub.sendall(cmd(b"PUBLISH", b"c", big)); recv_until(pub, 4)
            if srv.dropped_subscribers: break
        assert srv.dropped_subscribers == 1 and b"c" not in srv.channels      # registry entry removed with its last subscriber
        pub.sendall(cmd(b"PING")); assert recv_until(pub, 7) == b"+PONG\r\n"      # the server and the publisher are fine
        slow.close(); pub.close()


def test_official_client_pubsub_roundtrip():
    with Running() as srv:
        r = redis.Redis(port=srv.port, socket_timeout=3)
        p = r.pubsub(ignore_subscribe_messages=True)
        p.subscribe("room:1")
        assert r.publish("room:1", "hi") == 1
        m = None
        for _ in range(20):
            m = p.get_message(timeout=0.2)
            if m: break
        assert m and m["type"] == "message" and m["channel"] == b"room:1" and m["data"] == b"hi"
        p.unsubscribe("room:1"); p.close()
        assert r.publish("room:1", "gone") == 0
        r.close()


def test_decrby_subtracts_validates_and_creates_missing_keys():
    s, _ = mk()
    assert run(s, b"DECRBY", b"n", b"5") == b":-5\r\n"  # missing key starts from 0
    assert run(s, b"DECRBY", b"n", b"-7") == b":2\r\n"                          # a negative decrement adds
    assert run(s, b"INCRBY", b"n", b"10") == b":12\r\n"
    assert run(s, b"DECRBY", b"n", b"x").startswith(b"-ERR value is not an integer")
    assert run(s, b"DECRBY", b"n").startswith(b"-ERR wrong number of arguments")
    run(s, b"SET", b"big", str(-(2 ** 63)).encode())
    assert run(s, b"DECRBY", b"big", b"1").startswith(b"-ERR increment or decrement would overflow")
