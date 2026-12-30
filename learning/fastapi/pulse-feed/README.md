# PulseFeed

Server-Sent Events (SSE) with FastAPI: one-way server → browser push over plain HTTP, with reconnect and replay.

- `GET /events` streams `text/event-stream`. `POST /publish` (bearer token) pushes an event. `GET /` is a demo page using `EventSource`.
- **Replay**: every event has an `id:`. When the browser reconnects it automatically sends `Last-Event-ID`; the server replays what was missed from a bounded ring buffer (default 100 events), atomically with registering the live subscription so nothing is lost or duplicated in between. If the gap is older than the buffer, the client gets an `event: resync` notice (without an `id`, so it can't move the resume point) and should refetch state.
- **Heartbeat**: a `: ping` comment line every 15 s when idle so proxies/load balancers don't close a quiet connection. `retry: 3000` tells the browser how long to wait before reconnecting.
- **Slow consumers** are cut off: each subscriber has a bounded queue; when it fills the subscriber is dropped (it drains what it already had, then the stream ends and the browser reconnects and replays). Memory per client is bounded. This is the BackpressureLab "shed" policy applied to a fan-out.
- **Disconnects**: `finally` unsubscribes on client disconnect or task cancel (no leaked subscribers). A subscriber cap returns 503.
- **Security/robustness**: publishing needs `Authorization: Bearer $PULSE_TOKEN` (constant-time compare; the app refuses to start without one); payload ≤ 8 KB, event names limited to `[A-Za-z0-9_.:-]{1,64}`; the framing code splits newlines into separate `data:` lines so a payload can't inject fields or fake events; `Last-Event-ID` from the client is only accepted as a short non-negative ASCII integer; the page inserts text with `textContent` (no HTML parsing). `GET /events` itself is **unauthenticated** (anyone who can reach it can listen); add auth before putting private data on it. Native `EventSource` can't set headers, so that means cookies or a signed query token.

```
pip install -r requirements.txt
PULSE_TOKEN=change-me uvicorn app:app --port 8000     # open http://localhost:8000/
curl -H "Authorization: Bearer change-me" -H "content-type: application/json" -d '{"data":"hi"}' localhost:8000/publish
python -m pytest -q       # 32 tests
```

## Verified
- 32 tests pass (3 consecutive runs): framing and injection resistance, id parsing, ordered delivery to all subscribers, replay with no gap/duplicate, caught-up resume, buffer-overflow resync, future resume id, heartbeat, cancellation unsubscribes, slow consumer dropped with bounded memory, subscriber cap, bounded history; plus HTTP against a **real uvicorn server** (headers, publish round trip, header and query resume, junk header ignored, heartbeat on the wire, disconnect frees the subscriber, auth and validation, 503 at cap, page checks).
- 10 mutants caught (replay off-by-one, no resync, subscriber leak, slow consumer ignored, multi-line unsplit, unchecked event name, weak id parsing, no cap, no heartbeat, no payload cap).
- **Real Chrome** (puppeteer-core): the page connected; 4 published events rendered, an `<img onerror>` payload was displayed as text (0 `<img>` elements created); with the network emulated **offline**, an event was published, then the network came back: `EventSource` reconnected on its own and the missed event appeared (replay via `Last-Event-ID` works end to end).
- Honest test-harness note: my first `read_events` test helper broke out of `httpx.iter_text()`, which closes the response; that made the "503 at cap" test look like a server bug. The server was right; the helper was fixed.

## Not verified / limits
- Single process, in-memory: ids reset on restart (a resume id from the "future" is treated as caught-up, which can silently skip events; production needs persistent ids). Multiple workers/replicas would need Redis or similar fan-out.
- A user-published event literally named `resync` is indistinguishable from the system notice. Reserve the name or prefix user events.
- Behaviour behind real proxies (nginx buffering, HTTP/1.1 connection limit of 6 per browser domain) was not tested; `X-Accel-Buffering: no` is set but unverified. HTTP/2 removes the connection limit.
- No load test of many thousands of concurrent streams.
