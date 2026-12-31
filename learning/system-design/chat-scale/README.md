# ChatScale — WebSocket chat scaled across instances with Redis Pub/Sub

Several chat servers, each holding only its own WebSocket connections. A message sent on server A reaches
users on server B because every server publishes to a per-room Redis channel (`chat:room:<room>`) and
subscribes to the rooms that have local members.

## Design
- `ChatHub` delivers to local sockets immediately and publishes to the bus; the bus message carries an
  **origin id** so the publisher ignores its own echo (no double delivery).
- One listener task owns the Pub/Sub connection; subscribe/unsubscribe go through a command queue so they
  are serialised with message reads.
- Guards: per-connection token-bucket rate limit (burst default 20), max connections, send timeout that
  drops slow consumers, `bus_timeout` so a dead bus cannot stall senders, bus-message shape validation,
  WebSocket origin allowlist, `/health`.
- `bus_reconnects` counts silent redis-py reconnects (via `register_connect_callback`) — Pub/Sub has no
  replay, so messages sent during the gap are lost; the counter makes that visible.
- `use_bus=False` is a negative control: two hubs without the bus do NOT see each other's messages.

## Verified
`python -m pytest -q` — 19 tests, two consecutive green runs: two live uvicorn servers + real WebSocket
clients, cross-instance delivery, no echo, room isolation, rate limiting, slow consumer eviction, bus outage.
Mutation check: 19 mutants, 18 caught; the survivor ("always subscribe") is equivalent because Redis
SUBSCRIBE is idempotent.

## NOT verified / caveats
- The bus is **MiniRedis** (this repo's RESP server), not real Redis; no Nginx / Docker Compose was run.
- Pub/Sub is at-most-once with no replay or history; ordering is per-publisher only.
- Rate limits are per connection, per instance (not global).
