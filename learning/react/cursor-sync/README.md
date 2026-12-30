# CursorSync: live multiplayer cursors over WebSockets

A React hook (`useCursorSync`) plus a small Node relay server. Open the page in two windows and each sees the other's cursor move in real time. Positions are sent as fractions of the stage (0 to 1), so different window sizes line up.

```bash
npm install
npm run server     # relay on ws://127.0.0.1:8471 (accepts the Vite dev/preview origins only)
npm run dev        # in another terminal; open two tabs, optionally ?name=Ada
npm test           # 45 tests (vitest: hook, parsing, and a real WebSocket server)
npm run build
```

## Design
**Client (`src/lib/`)**
- `useCursorSync` owns the socket: connect, reconnect with **exponential backoff and full jitter** (500 ms doubling to 15 s, reset after a successful open), clean shutdown on unmount (no reconnect, pending retry cancelled).
- **Throttling:** `throttleLatest` sends at most one move per 33 ms (about 30/s) and always delivers the **latest** position (trailing edge), so the final resting position is never lost.
- **Never trust the relay:** `parseServerMessage` validates every frame (types, finite numbers, name length, `#rrggbb` colour, frame size, peer-list bound) and drops anything else. Names are rendered as React text, never HTML.
- **Idle, not deleted:** a peer silent for 5 s is faded (`idle`), but stays known until a real `leave`. The next move revives them.
- **Tuning options in a ref:** only `url` and `name` reconnect. Passing an inline function as an option cannot cause a reconnect storm.

**Server (`server/server.mjs`)**
- Fan-out relay with no history: `hello` (your id and who is here), `join`, `cursor`, `leave`. Senders never get their own moves back.
- **Validation:** JSON parsed in a try block; only `move` (finite numbers, clamped to 0..1) and `name` (control characters and `<>` stripped, 20 characters max) are accepted; everything else is dropped without disconnecting.
- **Limits:** `maxPayload` 512 bytes (oversize closes the connection with 1009), a token-bucket rate limit of 60 messages per second per client (extra moves are dropped, which is safe because moves are lossy by nature), and a 50-client cap (1013 when full).
- **Origin allow-list** (`allowedOrigins`): blocks cross-site WebSocket hijacking, where another website's script connects to your local relay from the user's browser.
- **Heartbeat:** a ping every 15 s; a client that misses a pong is terminated, so peers that vanish without a clean close (lid shut, Wi-Fi drop) do not linger.
- Not included: authentication. Anyone allowed by Origin can join.

## Verified
- **45 tests:** frame validation (11 malformed cases and bounds), reducer rules, idle flagging and revival, throttle behaviour with fake timers, backoff bounds; hook tests with a fake socket (connect, garbage frames, name, throttled sends, reconnect timing with jitter, URL change, re-render does not reconnect, unmount cleanup, retry cancellation); component XSS and idle styling; and a **real WebSocket server** with real clients (broadcast without echo, validation, rate limiting, oversize close, client cap, Origin rejection, name sanitising, heartbeat termination).
- **Mutation checks, each caught:** removing the Origin check, the rate limiter, the coordinate clamp, "ignore moves from unknown peers", and putting unstable dependencies back into the hook's effect (a reconnect storm, caught by two tests).
- **Real Chrome with two tabs and the real relay:**
  - Names and positions propagated; a move to 25% / 75% appeared on the other tab at 25% / 75% (cursor pixel offset 202, 317 against an expected 201, 318).
  - 600 pointer moves in about 3.2 s produced **88 WebSocket sends** (about 27 per second).
  - After 5.6 s of silence the other tab showed the cursor faded, and it moved to the new position on Ada's next move.
  - Closing a tab removed its cursor on the other tab. No page errors.

## Bugs found along the way
1. **Unstable effect dependencies (unit test).** An inline `random: () => ...` option changed identity each render and tore down and reopened the socket every render. Fixed with the options-in-a-ref pattern.
2. **Idle peers deleted for good (real browser).** My first version pruned a cursor after 5 s of silence, and then ignored its later moves as "never saw it join", so a peer who paused vanished permanently. The unit tests missed it because none moved a cursor after the timeout. Fixed by marking idle instead of deleting, with a regression test.
3. The first server tests failed because the port is only known after `listening`; `ready` is now exposed.

## Limits
- The relay is a single process with no persistence, no rooms, no auth. Scaling out would need a pub/sub backplane (Redis or similar) so peers on different relay instances can see each other.
- Cursor positions are fractions of the stage; layouts that reflow differently per client are not handled.
- I did not test on touch devices or measure latency over a real network (everything ran on localhost).

## Interview answers
- **Why throttle, and why trailing-edge?** Mouse events fire at 60 to 1000+ Hz; the network and other clients need about 30 Hz. The trailing edge guarantees the last position is delivered.
- **WebSocket vs SSE vs polling:** cursors need low-latency traffic in both directions; SSE is one-way, polling adds latency and overhead.
- **Backoff with jitter:** without jitter, every client that lost the server retries at the same instant (thundering herd).
- **Cross-site WebSocket hijacking:** browsers do not apply the same-origin policy to WebSockets, so the server must check `Origin`.
