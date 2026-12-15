import asyncio
import random

import httpx
import pytest
from fastapi.testclient import TestClient

from app import create_app
from dispatcher import Dispatcher, backoff_delay, is_retryable
from signing import sign, verify
from subscriber import create_subscriber

SECRET = b"test-secret-not-real"


def make(sub_app, secret=SECRET, **kw):
    naps = []

    async def sleep(s):
        naps.append(s)

    client = httpx.AsyncClient(transport=httpx.ASGITransport(app=sub_app), base_url="http://sub")
    kw.setdefault("timeout", 0.2)
    return Dispatcher(client, "http://sub/hook", secret, sleep=sleep, rng=random.Random(0), **kw), naps


def scripted(statuses):
    """Subscriber that returns the given statuses in order, then 200."""
    from fastapi import FastAPI, Response
    app = FastAPI()
    seq = list(statuses)
    app.state.calls = 0

    @app.post("/hook")
    async def hook():
        app.state.calls += 1
        s = seq.pop(0) if seq else 200
        if s == "hang":
            await asyncio.sleep(1)
        return Response(status_code=200 if s == "hang" else s)
    return app


# --- signing ---
def test_signature_roundtrip_and_tamper():
    sig = sign(SECRET, b'{"a":1}', 1000)
    assert verify(SECRET, b'{"a":1}', "1000", sig, now=1000)
    assert not verify(SECRET, b'{"a":2}', "1000", sig, now=1000)
    assert not verify(b"other", b'{"a":1}', "1000", sig, now=1000)
    assert not verify(SECRET, b'{"a":1}', "1000", "", now=1000)
    assert not verify(SECRET, b'{"a":1}', "abc", sig, now=1000)


def test_signature_rejects_replay_outside_window():
    sig = sign(SECRET, b"x", 1000)
    assert not verify(SECRET, b"x", "1000", sig, now=1000 + 301)


# --- backoff ---
def test_backoff_grows_exponentially_with_bounded_jitter_and_cap():
    rng = random.Random(0)
    for attempt, base_part in [(1, 1), (2, 2), (3, 4), (4, 8)]:
        d = backoff_delay(attempt, 1.0, 30.0, rng)
        assert base_part <= d <= base_part + 1
    assert backoff_delay(20, 1.0, 30.0, rng) <= 31


def test_jitter_actually_varies():
    rng = random.Random(1)
    assert len({backoff_delay(3, 1, 30, rng) for _ in range(20)}) > 1


def test_retryable_classification():
    assert all(is_retryable(s) for s in (500, 502, 503, 408, 429))
    assert not any(is_retryable(s) for s in (400, 401, 404, 422))


# --- delivery ---
async def test_happy_path_one_attempt():
    sub = create_subscriber(SECRET)
    d, naps = make(sub)
    r = await d.deliver("e1", {"a": 1})
    assert (r.outcome, r.attempts, naps) == ("delivered", 1, [])
    assert sub.state.process_count == 1


async def test_retries_then_succeeds_with_increasing_waits():
    d, naps = make(scripted([500, 503, "hang"]))
    r = await d.deliver("e1", {})
    assert (r.outcome, r.attempts) == ("delivered", 4)
    assert [a[1] for a in d.attempt_log("e1")] == ["500", "503", "timeout", "200"]
    assert len(naps) == 3 and naps[0] < naps[1] < naps[2]


async def test_gives_up_into_dlq_after_max_attempts():
    app = scripted([500] * 10)
    d, naps = make(app, max_attempts=3)
    r = await d.deliver("e1", {"x": 1})
    assert r.outcome == "dead_lettered" and app.state.calls == 3 and len(naps) == 2
    assert d.dead_letters()[0]["payload"] == {"x": 1}
    assert d.dead_letters()[0]["attempts"] == 3


async def test_permanent_4xx_is_not_retried():
    app = scripted([404])
    d, naps = make(app)
    r = await d.deliver("e1", {})
    assert r.outcome == "dead_lettered" and app.state.calls == 1 and naps == []


async def test_wrong_secret_is_rejected_401_and_dead_lettered_without_retry():
    sub = create_subscriber(b"a-different-secret")
    d, _ = make(sub)
    r = await d.deliver("e1", {})
    assert r.outcome == "dead_lettered" and "401" in r.reason and sub.state.process_count == 0


async def test_lost_response_causes_duplicate_that_receiver_dedupes():
    sub = create_subscriber(SECRET, lose_response_rate=1.0, seed=0)
    d, _ = make(sub, max_attempts=3)
    r = await d.deliver("e1", {})
    assert r.outcome == "dead_lettered"            # sender never saw a 2xx
    assert sub.state.process_count == 1            # but the side effect happened once
    assert sub.state.duplicates == 2


async def test_replay_from_dlq_after_receiver_recovers():
    app = scripted([500, 500])
    d, _ = make(app, max_attempts=2)
    assert (await d.deliver("e1", {"k": "v"})).outcome == "dead_lettered"
    assert (await d.replay("e1")).outcome == "delivered"
    assert d.dead_letters() == []
    with pytest.raises(KeyError):
        await d.replay("e1")


async def test_tampered_body_fails_verification_at_receiver():
    sub = create_subscriber(SECRET)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=sub), base_url="http://s") as c:
        ts = 1
        sig = sign(SECRET, b'{"amount":1}', ts)
        r = await c.post("/hook", content=b'{"amount":999}',
                         headers={"X-Timestamp": str(ts), "X-Signature": sig, "X-Event-Id": "e"})
        assert r.status_code == 401


# --- API ---
def test_api_accepts_event_and_validates_id():
    sub = create_subscriber(SECRET)
    d, _ = make(sub)
    with TestClient(create_app(d)) as c:
        assert c.post("/events?event_id=bad id!", json={}).status_code == 422
        r = c.post("/events?event_id=evt_1", json={"a": 1})
        assert r.status_code == 202
        got = c.get("/events/evt_1").json()
        assert got["result"]["outcome"] == "delivered"
    assert sub.state.process_count == 1


def test_api_requires_config_instead_of_hardcoded_secret(monkeypatch):
    monkeypatch.delenv("WEBHOOK_SECRET", raising=False)
    with pytest.raises(RuntimeError):
        create_app()
