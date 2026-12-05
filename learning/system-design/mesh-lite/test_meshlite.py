import asyncio
import random

import httpx
import pytest

from backends import create_service_b
from loadtest import run
from sidecar import Upstream, create_sidecar, parse_upstreams

TOKEN = "t0k3n"


def upstream(name, app, weight=1.0):
    return Upstream(name, httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=f"http://{name}"), weight)


class FlakyThenOk:
    """ASGI app: first `fail_first` calls return 503, then 200. Counts calls."""

    def __init__(self, fail_first):
        self.fail_first, self.calls = fail_first, 0

    async def __call__(self, scope, receive, send):
        await receive()
        self.calls += 1
        status = 503 if self.calls <= self.fail_first else 200
        await send({"type": "http.response.start", "status": status, "headers": [(b"content-type", b"text/plain")]})
        await send({"type": "http.response.body", "body": b"ok" if status == 200 else b"no"})


def client_for(sidecar):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=sidecar), base_url="http://sidecar")


def go(coro):
    return asyncio.run(coro)


def test_handshake_rejects_missing_and_wrong_token_and_never_reaches_backend():
    backend = FlakyThenOk(0)

    async def t():
        sc = create_sidecar([upstream("v1", backend)], TOKEN)
        async with client_for(sc) as c:
            codes = [(await c.get("/x")).status_code,
                     (await c.get("/x", headers={"X-Mesh-Token": "wrong"})).status_code,
                     (await c.get("/x", headers={"X-Mesh-Token": TOKEN})).status_code]
        return codes, sc.state.stats["rejected"]

    codes, rejected = go(t())
    assert codes == [403, 403, 200]
    assert rejected == 2 and backend.calls == 1


def test_empty_token_refuses_to_start():
    with pytest.raises(ValueError):
        create_sidecar([upstream("v1", FlakyThenOk(0))], "")


def test_retries_with_exponential_backoff_then_succeeds():
    backend, sleeps = FlakyThenOk(2), []

    async def fake_sleep(s):
        sleeps.append(s)

    async def t():
        sc = create_sidecar([upstream("v1", backend)], TOKEN, sleep=fake_sleep, backoff_base_s=0.05)
        async with client_for(sc) as c:
            return await c.get("/x", headers={"X-Mesh-Token": TOKEN})

    r = go(t())
    assert r.status_code == 200 and r.headers["x-mesh-attempts"] == "3"
    assert sleeps == [0.05, 0.1]
    assert backend.calls == 3


def test_gives_up_after_max_attempts_and_passes_failure_through():
    backend = FlakyThenOk(99)

    async def t():
        sc = create_sidecar([upstream("v1", backend)], TOKEN, sleep=lambda s: asyncio.sleep(0))
        async with client_for(sc) as c:
            r = await c.get("/x", headers={"X-Mesh-Token": TOKEN})
        return r, sc.state.stats

    r, stats = go(t())
    assert r.status_code == 503 and backend.calls == 3
    assert stats["failed"] == 1


def test_post_is_not_retried_without_idempotency_key_but_is_with_one():
    async def t(headers):
        backend = FlakyThenOk(1)
        sc = create_sidecar([upstream("v1", backend)], TOKEN, sleep=lambda s: asyncio.sleep(0))
        async with client_for(sc) as c:
            r = await c.post("/orders", content=b"{}", headers={"X-Mesh-Token": TOKEN, **headers})
        return r.status_code, backend.calls

    assert go(t({})) == (503, 1)  # a blind retry could create a duplicate order
    assert go(t({"Idempotency-Key": "abc"})) == (200, 2)


def test_unreachable_upstream_becomes_502():
    async def boom(request):
        raise httpx.ConnectError("down")

    dead = Upstream("v1", httpx.AsyncClient(transport=httpx.MockTransport(boom), base_url="http://dead"), 1)

    async def t():
        sc = create_sidecar([dead], TOKEN, sleep=lambda s: asyncio.sleep(0))
        async with client_for(sc) as c:
            return (await c.get("/x", headers={"X-Mesh-Token": TOKEN})).status_code

    assert go(t()) == 502


def test_mesh_token_is_not_forwarded_to_the_backend():
    seen = {}

    async def app(scope, receive, send):
        await receive()
        seen.update({k.decode(): v.decode() for k, v in scope["headers"]})
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    async def t():
        sc = create_sidecar([upstream("v1", app)], TOKEN)
        async with client_for(sc) as c:
            await c.get("/x", headers={"X-Mesh-Token": TOKEN, "X-Custom": "keep"})

    go(t())
    assert "x-mesh-token" not in seen and seen["x-custom"] == "keep"


def test_weighted_split_matches_configured_weights():
    async def t():
        sc = create_sidecar(
            [upstream("v1", create_service_b("v1"), 80), upstream("v2", create_service_b("v2"), 20)],
            TOKEN, rng=random.Random(7))
        async with client_for(sc) as c:
            for _ in range(1000):
                await c.get("/hello", headers={"X-Mesh-Token": TOKEN})
        return sc.state.stats["served"]

    served = go(t())
    assert served["v1"] + served["v2"] == 1000
    assert 750 <= served["v1"] <= 850  # ~80% (binomial sd ~ 13)


def test_parse_upstreams():
    ups = parse_upstreams("v1=http://localhost:9001@80, v2=http://localhost:9002@20")
    assert [(u.name, u.weight) for u in ups] == [("v1", 80.0), ("v2", 20.0)]
    for bad in ("", "v1=http://x@0", "nonsense"):
        with pytest.raises(ValueError):
            parse_upstreams(bad)


def test_end_to_end_service_a_through_sidecar_with_flaky_backends():
    res = go(run(n=100))
    assert sum(res["versions"].values()) + res["failures"] == 100
    assert res["retried"] > 0  # retries masked failures A never saw
    assert res["failures"] < 10  # 0.2^3 = 0.8% expected
