# MiniRedis

A small Redis-compatible server speaking **RESP2** over TCP, on asyncio. Real Redis clients (`redis-py`) can talk to it.

Commands: `PING ECHO GET SET(EX|PX|NX|XX) DEL EXISTS EXPIRE PEXPIRE TTL PTTL PERSIST INCR DECR INCRBY DECRBY KEYS DBSIZE FLUSHALL QUIT`.
`SET key value NX EX 8` works, so this is enough to run the CronLock-style distributed-lock pattern against it.
**Pub/Sub** (added for CacheWave and ChatScale): `SUBSCRIBE`, `UNSUBSCRIBE`, `PUBLISH` (no `PSUBSCRIBE`/patterns). RESP2 semantics: a subscribed connection may only run (UN)SUBSCRIBE/PING/QUIT; delivery is fire-and-forget (no replay), like Redis; a subscriber whose unsent backlog exceeds `MAX_SUBSCRIBER_BACKLOG` (1 MB) is disconnected (`dropped_subscribers` counter) instead of buffering forever.

```
python miniredis.py          # listens on 127.0.0.1:6390
python -m pytest -q          # 60 tests (needs: pip install redis pytest)
```

## How it works
- **Parser** (`parse_command`): incremental. It returns "need more bytes" until a full command is buffered, so TCP fragmentation (tested at every split point, and byte-dribbled over a socket) and **pipelining** (many commands in one read, replies in order) both work. Handles array-of-bulk-strings plus inline commands (telnet style). Binary-safe values (CRLF and NUL inside).
- **Limits** (a hostile client is the normal case for a server): max 1,024 arguments, 1 MB per bulk string, 64 KB per header/inline line, 2 MB buffered per connection. Violations get `-ERR Protocol error` and the connection is closed, like Redis; replies already computed for earlier pipelined commands are still sent.
- **Expiry**: *lazy* (every access checks the deadline; a key is expired when `deadline <= now`) plus *active* (every 100 ms sample 20 keys that have a TTL, delete the expired ones, repeat while more than 25% of the sample was expired; the Redis algorithm). Lazy alone leaks memory for keys nobody reads; active alone would return stale data between sweeps. The clock is injectable so tests control time.
- Plain `SET` clears an old TTL; `INCR` keeps it; `EXPIRE` with a non-positive value deletes; `TTL` rounds up; errors reply on one line only (CR/LF stripped).
- Single-threaded event loop: each command runs to completion before the next, which is what makes `INCR` and `SET NX` atomic.

## Verified
- 51 tests pass: parser edge cases and oversize rejection, every command's semantics on a fake clock, active vs lazy expiry accounting, real TCP: split writes, 500-command pipeline, inline, protocol error then close and server still healthy, QUIT, 20 concurrent clients × 100 `INCR` = exactly 2000, background sweep, connection count back to zero.
- **Compatibility with the official `redis-py` 8.2.1 client** (ping, set/get/nx/ex, ttl, incr, exists, delete, expire, keys, non-transactional pipeline, and the `SET NX EX` lock pattern) passes. redis-py logs a warning that the server doesn't support `HELLO`/RESP3 and falls back to RESP2; that is expected.
- 14 mutants run; 12 caught. Two survived at first and led to test fixes (a single active-expiry round was accepted; error replies were not checked for smuggled newlines); both are now caught. One (`isalpha` guard before the `cmd_` lookup) is an **equivalent mutant**: the `cmd_` prefix already prevents lookups of dunder names.
- A real bug found by running redis-py: `stop()` hung on Python 3.14 because `wait_closed()` waits for open client connections; the server now closes live connections on stop.

- **Pub/Sub, 9 tests + 14 mutants** (13 caught; the survivor — skipping the `is_closing()` check before writing — is equivalent because a closed subscriber is also removed by the connection handler's cleanup): ack frames and counts, fan-out to 5 subscribers with a binary payload, ordering of 50 messages, unsubscribe, subscribed-mode restrictions, disconnect cleanup, arity errors, a slow subscriber that never reads being dropped while the publisher keeps working, and `redis-py`'s `pubsub()` round-trip.

## Not verified / not implemented
- Not compared against a real `redis-server` (none installed; no Docker here), only against the redis-py client and my reading of the protocol.
- **Not implemented**: MULTI/EXEC (redis-py pipelines need `transaction=False`), general Lua. `EVAL` only recognises the single compare-and-delete lock-release script by its exact text (used by CronLock) and refuses everything else; it is not a Lua interpreter. Also missing: `PSUBSCRIBE`/`PUBSUB`, other types (lists, hashes, sets), persistence, auth, RESP3/`HELLO`, `SET ... GET/KEEPTTL`, `SCAN`. `KEYS` is O(n) like the real one.
- Loopback only and no authentication: do not expose it.
