"""MiniRedis: a tiny Redis-compatible server speaking RESP2 over TCP (asyncio).

Commands: PING ECHO GET SET(EX|PX|NX|XX) DEL EXISTS EXPIRE PEXPIRE TTL PTTL PERSIST INCR DECR INCRBY KEYS DBSIZE FLUSHALL QUIT
plus EVAL for exactly one recognised script (compare-and-delete lock release), not general Lua
Pub/Sub (server layer): SUBSCRIBE UNSUBSCRIBE PUBLISH (no PSUBSCRIBE / patterns). RESP2 semantics: a subscribed connection may only
issue SUBSCRIBE/UNSUBSCRIBE/PING/QUIT. Delivery is fire-and-forget (no replay, no persistence) exactly like Redis Pub/Sub; a subscriber
whose socket write buffer exceeds MAX_SUBSCRIBER_BACKLOG bytes is disconnected instead of letting memory grow without bound.
Expiry: LAZY (a key is checked when touched) + ACTIVE (a background cycle samples keys that have a TTL, like real Redis).
Binds to 127.0.0.1 only and has NO authentication: a learning toy, not something to expose to a network.
"""
from __future__ import annotations

import asyncio
import fnmatch
import math
import random
import time
from typing import Callable, Optional

MAX_BULK = 1_000_000          # bytes in one argument (real Redis: 512 MB); bounds memory per connection
MAX_ARGS = 1024               # elements in one command array
MAX_LINE = 65_536             # longest header / inline line
MAX_BUFFER = 2_000_000        # unparsed bytes we are willing to hold per connection
MAX_SUBSCRIBER_BACKLOG = 1_000_000   # unsent pub/sub bytes allowed per subscriber before it is dropped


class ProtocolError(Exception):
    pass


# ---------------------------------------------------------------- RESP encoding
def simple(s: str) -> bytes: return b"+" + s.encode() + b"\r\n"
def error(s: str) -> bytes: return b"-" + s.replace("\r", " ").replace("\n", " ").encode() + b"\r\n"
def integer(n: int) -> bytes: return b":" + str(n).encode() + b"\r\n"
def bulk(b: Optional[bytes]) -> bytes:
    return b"$-1\r\n" if b is None else b"$" + str(len(b)).encode() + b"\r\n" + b + b"\r\n"
def array(items: list[bytes]) -> bytes: return b"*" + str(len(items)).encode() + b"\r\n" + b"".join(items)


# ---------------------------------------------------------------- RESP parsing
def parse_command(buf: bytes | bytearray) -> tuple[Optional[list[bytes]], int]:
    """Parse ONE command from the front of buf. Returns (args, bytes_consumed), or (None, 0) if incomplete.
    Accepts the array-of-bulk-strings form clients send, and inline commands (`PING\\r\\n`, as typed into telnet).
    Raises ProtocolError for malformed or oversized input."""
    if not buf:
        return None, 0
    if buf[0:1] != b"*":
        end = buf.find(b"\n")
        if end == -1:
            if len(buf) > MAX_LINE:
                raise ProtocolError("inline command too long")
            return None, 0
        line = bytes(buf[:end]).rstrip(b"\r")
        if len(line) > MAX_LINE:
            raise ProtocolError("inline command too long")
        return line.split(), end + 1                       # empty line -> [] (caller ignores)
    pos = 0
    line, pos = _read_line(buf, pos)
    if line is None:
        return None, 0
    try:
        n = int(line[1:])
    except ValueError:
        raise ProtocolError("invalid multibulk length")
    if n > MAX_ARGS:
        raise ProtocolError("invalid multibulk length")
    if n <= 0:
        return [], pos
    args: list[bytes] = []
    for _ in range(n):
        line, pos2 = _read_line(buf, pos)
        if line is None:
            return None, 0
        if line[:1] != b"$":
            raise ProtocolError(f"expected '$', got '{line[:1].decode(errors='replace')}'")
        try:
            ln = int(line[1:])
        except ValueError:
            raise ProtocolError("invalid bulk length")
        if ln < 0 or ln > MAX_BULK:
            raise ProtocolError("invalid bulk length")
        if len(buf) < pos2 + ln + 2:
            return None, 0
        if buf[pos2 + ln:pos2 + ln + 2] != b"\r\n":
            raise ProtocolError("bulk string not terminated by CRLF")
        args.append(bytes(buf[pos2:pos2 + ln]))
        pos = pos2 + ln + 2
    return args, pos


def _read_line(buf: bytes | bytearray, pos: int) -> tuple[Optional[bytes], int]:
    end = buf.find(b"\r\n", pos)
    if end == -1:
        if len(buf) - pos > MAX_LINE:
            raise ProtocolError("header too long")
        return None, pos
    if end - pos > MAX_LINE:
        raise ProtocolError("header too long")
    return bytes(buf[pos:end]), end + 2


# ---------------------------------------------------------------- the store + commands
class Store:
    def __init__(self, clock: Callable[[], float] = time.time, rng: random.Random | None = None) -> None:
        self._clock = clock
        self._rng = rng or random.Random()
        self.data: dict[bytes, bytes] = {}
        self.expires: dict[bytes, float] = {}              # key -> absolute deadline (seconds)
        self.lazy_expired = 0                               # instrumentation
        self.active_expired = 0

    # -- expiry
    def _alive(self, key: bytes) -> bool:
        """Lazy expiry: drop the key if its deadline passed. Called on every access."""
        d = self.expires.get(key)
        if d is not None and d <= self._clock():
            self.data.pop(key, None)
            del self.expires[key]
            self.lazy_expired += 1
            return False
        return key in self.data

    def active_expire_cycle(self, sample: int = 20, max_rounds: int = 16) -> int:
        """Redis-style: sample keys WITH a TTL; delete expired ones; repeat while >25% of the sample was expired."""
        removed = 0
        for _ in range(max_rounds):
            keys = list(self.expires)
            if not keys:
                break
            picked = self._rng.sample(keys, min(sample, len(keys)))
            now = self._clock()
            dead = [k for k in picked if self.expires[k] <= now]
            for k in dead:
                self.data.pop(k, None)
                del self.expires[k]
            removed += len(dead)
            self.active_expired += len(dead)
            if len(dead) * 4 <= len(picked):
                break
        return removed

    # -- dispatch
    def execute(self, args: list[bytes]) -> bytes:
        if not args:
            return b""
        name = args[0].upper().decode("latin-1")
        fn = getattr(self, "cmd_" + name.lower(), None) if name.isalpha() else None
        if fn is None:
            return error(f"ERR unknown command '{name[:40]}'")
        try:
            return fn(args[1:])
        except _Arity:
            return error(f"ERR wrong number of arguments for '{name.lower()}' command")
        except _Err as e:
            return error(str(e))

    @staticmethod
    def _need(a: list[bytes], lo: int, hi: int | None = None) -> None:
        if len(a) < lo or (hi is not None and len(a) > hi):
            raise _Arity

    @staticmethod
    def _int(b: bytes) -> int:
        try:
            v = int(b)
        except ValueError:
            raise _Err("ERR value is not an integer or out of range")
        if not -(2 ** 63) <= v < 2 ** 63:
            raise _Err("ERR value is not an integer or out of range")
        return v

    def cmd_ping(self, a): self._need(a, 0, 1); return bulk(a[0]) if a else simple("PONG")
    def cmd_echo(self, a): self._need(a, 1, 1); return bulk(a[0])
    def cmd_quit(self, a): return simple("OK")
    def cmd_dbsize(self, a): self._need(a, 0, 0); return integer(sum(1 for k in list(self.data) if self._alive(k)))
    def cmd_flushall(self, a): self.data.clear(); self.expires.clear(); return simple("OK")

    def cmd_get(self, a):
        self._need(a, 1, 1)
        return bulk(self.data[a[0]]) if self._alive(a[0]) else bulk(None)

    def cmd_set(self, a):
        self._need(a, 2)
        key, val, opts = a[0], a[1], [o.upper() for o in a[2:]]
        ttl: Optional[float] = None
        nx = xx = False
        i = 0
        while i < len(opts):
            o = opts[i]
            if o in (b"EX", b"PX"):
                if ttl is not None or i + 1 >= len(opts):
                    raise _Err("ERR syntax error")
                n = self._int(a[2 + i + 1])
                if n <= 0:
                    raise _Err("ERR invalid expire time in 'set' command")
                ttl = n if o == b"EX" else n / 1000
                i += 2
            elif o == b"NX":
                nx = True; i += 1
            elif o == b"XX":
                xx = True; i += 1
            else:
                raise _Err("ERR syntax error")
        if nx and xx:
            raise _Err("ERR syntax error")
        exists = self._alive(key)
        if (nx and exists) or (xx and not exists):
            return bulk(None)
        self.data[key] = val
        if ttl is None:
            self.expires.pop(key, None)                    # a plain SET clears any old TTL (like Redis)
        else:
            self.expires[key] = self._clock() + ttl
        return simple("OK")

    def cmd_del(self, a):
        self._need(a, 1)
        n = 0
        for k in a:
            if self._alive(k):
                del self.data[k]
                self.expires.pop(k, None)
                n += 1
        return integer(n)

    def cmd_exists(self, a):
        self._need(a, 1)
        return integer(sum(1 for k in a if self._alive(k)))      # a key listed twice counts twice, like Redis

    def _expire(self, a, mult: float):
        self._need(a, 2, 2)
        n = self._int(a[1])
        if not self._alive(a[0]):
            return integer(0)
        if n <= 0:
            del self.data[a[0]]
            self.expires.pop(a[0], None)
            return integer(1)
        self.expires[a[0]] = self._clock() + n * mult
        return integer(1)

    def cmd_expire(self, a): return self._expire(a, 1)
    def cmd_pexpire(self, a): return self._expire(a, 0.001)

    def _ttl(self, a, to_units: float):
        self._need(a, 1, 1)
        if not self._alive(a[0]):
            return integer(-2)
        d = self.expires.get(a[0])
        if d is None:
            return integer(-1)
        return integer(max(0, math.ceil((d - self._clock()) * to_units)))

    def cmd_ttl(self, a): return self._ttl(a, 1)
    def cmd_pttl(self, a): return self._ttl(a, 1000)

    def cmd_persist(self, a):
        self._need(a, 1, 1)
        if self._alive(a[0]) and a[0] in self.expires:
            del self.expires[a[0]]
            return integer(1)
        return integer(0)

    def _incr(self, key: bytes, by: int) -> bytes:
        cur = self._int(self.data[key]) if self._alive(key) else 0
        new = cur + by
        if not -(2 ** 63) <= new < 2 ** 63:
            raise _Err("ERR increment or decrement would overflow")
        self.data[key] = str(new).encode()
        return integer(new)

    def cmd_incr(self, a): self._need(a, 1, 1); return self._incr(a[0], 1)
    def cmd_decr(self, a): self._need(a, 1, 1); return self._incr(a[0], -1)
    def cmd_incrby(self, a): self._need(a, 2, 2); return self._incr(a[0], self._int(a[1]))
    def cmd_decrby(self, a): self._need(a, 2, 2); return self._incr(a[0], -self._int(a[1]))  # redis-py's decr() sends DECRBY key 1

    # NOT a Lua interpreter. Real Redis lock libraries release with ONE script (compare the stored token, delete only if it
    # matches, atomically). That exact script is recognised by its text and executed natively; anything else is refused.
    RELEASE_SCRIPT = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end'

    def cmd_eval(self, a):
        self._need(a, 2)
        script = " ".join(a[0].decode("latin-1").split())
        if script != self.RELEASE_SCRIPT:
            raise _Err("ERR scripting is not supported (MiniRedis only recognises the compare-and-delete release script)")
        nkeys = self._int(a[1])
        if nkeys != 1 or len(a) != 4:
            raise _Err("ERR the release script needs exactly 1 key and 1 argument")
        key, token = a[2], a[3]
        if self._alive(key) and self.data[key] == token:
            del self.data[key]
            self.expires.pop(key, None)
            return integer(1)
        return integer(0)

    def cmd_keys(self, a):
        self._need(a, 1, 1)
        pat = a[0].decode("latin-1")
        return array([bulk(k) for k in sorted(self.data) if self._alive(k) and fnmatch.fnmatchcase(k.decode("latin-1"), pat)])


class _Err(Exception):
    pass


class _Arity(Exception):
    pass


# ---------------------------------------------------------------- the server
class MiniRedisServer:
    def __init__(self, host: str = "127.0.0.1", port: int = 0, store: Store | None = None, active_interval: float = 0.1) -> None:
        self.host, self.port = host, port
        self.store = store or Store()
        self._interval = active_interval
        self._server: Optional[asyncio.AbstractServer] = None
        self._sweeper: Optional[asyncio.Task] = None
        self.connections = 0
        self._writers: set[asyncio.StreamWriter] = set()
        self.channels: dict[bytes, set[asyncio.StreamWriter]] = {}
        self.dropped_subscribers = 0

    async def start(self) -> "MiniRedisServer":
        self._server = await asyncio.start_server(self._handle, self.host, self.port)
        self.port = self._server.sockets[0].getsockname()[1]
        self._sweeper = asyncio.create_task(self._sweep())
        return self

    async def stop(self) -> None:
        if self._sweeper:
            self._sweeper.cancel()
        if self._server:
            self._server.close()
            for w in list(self._writers):                   # wait_closed() waits for open connections on newer Pythons
                w.close()
            await self._server.wait_closed()

    async def _sweep(self) -> None:
        while True:
            await asyncio.sleep(self._interval)
            self.store.active_expire_cycle()

    async def _handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        self.connections += 1
        self._writers.add(writer)
        buf = bytearray()
        subs: set[bytes] = set()                              # channels this connection is subscribed to
        try:
            while True:
                chunk = await reader.read(65_536)
                if not chunk:
                    return
                buf += chunk
                out = bytearray()
                try:
                    while True:                              # pipelining: drain every complete command in the buffer
                        args, used = parse_command(buf)
                        if args is None:
                            break
                        del buf[:used]
                        if args and args[0].upper() == b"QUIT":
                            writer.write(bytes(out) + simple("OK"))
                            await writer.drain()
                            return
                        out += self._dispatch(args, writer, subs)
                except ProtocolError as e:
                    writer.write(bytes(out) + error(f"ERR Protocol error: {e}"))
                    await writer.drain()
                    return                                   # real Redis also closes the connection
                if len(buf) > MAX_BUFFER:
                    writer.write(error("ERR Protocol error: buffer too large"))
                    await writer.drain()
                    return
                if out:
                    writer.write(bytes(out))
                    await writer.drain()
        except (ConnectionError, asyncio.IncompleteReadError):
            pass
        finally:
            self.connections -= 1
            self._writers.discard(writer)
            self._drop_subscriber(writer, subs)
            writer.close()

    # ---------------------------------------------------------------- pub/sub
    def _dispatch(self, args: list[bytes], writer: asyncio.StreamWriter, subs: set[bytes]) -> bytes:
        if not args:
            return b""
        name = args[0].upper()
        if name == b"SUBSCRIBE":
            if len(args) < 2:
                return error("ERR wrong number of arguments for 'subscribe' command")
            out = b""
            for ch in args[1:]:
                subs.add(ch)
                self.channels.setdefault(ch, set()).add(writer)
                out += array([bulk(b"subscribe"), bulk(ch), integer(len(subs))])
            return out
        if name == b"UNSUBSCRIBE":
            targets = args[1:] or sorted(subs)
            if not targets:
                return array([bulk(b"unsubscribe"), bulk(None), integer(0)])
            out = b""
            for ch in targets:
                subs.discard(ch)
                members = self.channels.get(ch)
                if members is not None:
                    members.discard(writer)
                    if not members:
                        del self.channels[ch]
                out += array([bulk(b"unsubscribe"), bulk(ch), integer(len(subs))])
            return out
        if name == b"PUBLISH":
            if len(args) != 3:
                return error("ERR wrong number of arguments for 'publish' command")
            if subs:
                return error("ERR Can't execute 'publish': only (P)SUBSCRIBE / (P)UNSUBSCRIBE / PING / QUIT are allowed in this context")
            return integer(self._publish(args[1], args[2]))
        if subs:                                              # RESP2 subscribed mode
            if name == b"PING":
                return array([bulk(b"pong"), bulk(args[1] if len(args) > 1 else b"")])
            return error(f"ERR Can't execute '{name.decode(errors='replace').lower()}': only (P)SUBSCRIBE / (P)UNSUBSCRIBE / PING / QUIT are allowed in this context")
        return self.store.execute(args)

    def _publish(self, channel: bytes, payload: bytes) -> int:
        members = self.channels.get(channel)
        if not members:
            return 0
        frame = array([bulk(b"message"), bulk(channel), bulk(payload)])
        delivered = 0
        for w in list(members):
            if w.transport.is_closing():
                members.discard(w)
                continue
            if w.transport.get_write_buffer_size() > MAX_SUBSCRIBER_BACKLOG:
                self.dropped_subscribers += 1                 # slow consumer: drop it rather than buffer forever
                w.close()
                members.discard(w)
                continue
            w.write(frame)
            delivered += 1
        if not members:
            del self.channels[channel]
        return delivered

    def _drop_subscriber(self, writer: asyncio.StreamWriter, subs: set[bytes]) -> None:
        for ch in list(subs):
            members = self.channels.get(ch)
            if members is not None:
                members.discard(writer)
                if not members:
                    del self.channels[ch]
        subs.clear()


if __name__ == "__main__":
    async def main() -> None:
        s = await MiniRedisServer(port=6390).start()
        print(f"MiniRedis listening on {s.host}:{s.port}   (try: redis-cli -p 6390)")
        await asyncio.Event().wait()
    asyncio.run(main())
