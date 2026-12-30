import threading

import httpx
import pytest

from app import create_app
from vault import MAX_LIFETIME, LeaseError, Vault, generate_credential

TOKEN = "test-token-0123456789"
AUTH = {"Authorization": f"Bearer {TOKEN}"}


class Clock:
    def __init__(self): self.t = 1000.0
    def __call__(self): return self.t


@pytest.fixture
def v():
    return Vault(clock=Clock())


def test_credentials_are_unique_and_random():
    pairs = {generate_credential() for _ in range(500)}
    assert len(pairs) == 500 and all(len(p) >= 24 for _, p in pairs)


def test_issue_creates_a_working_credential_and_a_lease(v):
    lease, pw = v.issue(30)
    assert lease.state(v.clock()) == "active" and lease.expires_at == v.clock() + 30
    assert v.connect(lease.username, pw)
    assert not v.connect(lease.username, "wrong")
    assert not v.connect("nobody", pw)


def test_password_is_not_stored_in_the_lease_table(v):
    lease, pw = v.issue(30)
    dump = " ".join(str(r) for r in v._sql.execute("SELECT * FROM leases").fetchall())
    assert pw not in dump


@pytest.mark.parametrize("bad", [0, -1, 3601, 1.5, "30", None, True])
def test_ttl_validation(v, bad):
    with pytest.raises(ValueError):
        v.issue(bad)


def test_sweeper_revokes_expired_leases_and_destroys_credentials(v):
    a, pa = v.issue(10); b, pb = v.issue(100)
    v.clock.t += 11
    assert v.sweep() == 1
    assert v.get(a.lease_id).state(v.clock()) == "revoked" and not v.target.has_user(a.username)
    assert v.connect(b.username, pb)
    assert v.sweep() == 0                                   # idempotent


def test_expired_credential_is_refused_even_if_the_sweeper_never_ran(v):
    lease, pw = v.issue(10)
    v.clock.t += 11                                         # sweeper "down for 10 minutes"
    assert v.target.has_user(lease.username)                # the credential still physically exists...
    assert not v.connect(lease.username, pw)                # ...but access-time TTL check refuses it


def test_renew_extends_from_now(v):
    lease, pw = v.issue(10)
    v.clock.t += 6
    r = v.renew(lease.lease_id)
    assert r.expires_at == v.clock() + 10
    v.clock.t += 8
    assert v.connect(lease.username, pw)                    # would have expired at +10 without renew


def test_renew_rejected_after_expiry_or_revocation(v):
    a, _ = v.issue(5); b, _ = v.issue(50)
    v.clock.t += 6
    with pytest.raises(LeaseError) as e:
        v.renew(a.lease_id)                                 # expired, sweeper has not even run
    assert e.value.code == "gone"
    v.revoke(b.lease_id)
    with pytest.raises(LeaseError) as e:
        v.renew(b.lease_id)
    assert e.value.code == "gone"
    with pytest.raises(LeaseError) as e:
        v.renew("nope")
    assert e.value.code == "not_found"


def test_renew_cannot_exceed_max_lifetime(v):
    lease, _ = v.issue(3600)
    for _ in range(40):
        v.clock.t += 3000
        try:
            lease = v.renew(lease.lease_id, 3600)
        except LeaseError:
            break
    assert lease.expires_at <= lease.issued_at + MAX_LIFETIME


def test_two_renewals_do_not_stack(v):
    lease, _ = v.issue(10)
    v.clock.t += 5
    r1 = v.renew(lease.lease_id); r2 = v.renew(lease.lease_id)
    assert r1.expires_at == r2.expires_at == v.clock() + 10


def test_concurrent_renewals_leave_a_consistent_lease(v):
    lease, pw = v.issue(10)
    errs = []
    def go():
        try: v.renew(lease.lease_id)
        except Exception as e: errs.append(e)
    ts = [threading.Thread(target=go) for _ in range(20)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert not errs and v.get(lease.lease_id).expires_at == v.clock() + 10


def test_revoke_kills_the_credential_immediately(v):
    lease, pw = v.issue(1000)
    assert v.connect(lease.username, pw)
    v.revoke(lease.lease_id)
    assert not v.connect(lease.username, pw) and not v.target.has_user(lease.username)
    v.revoke(lease.lease_id)                                # idempotent


def test_sql_injection_in_lease_id_is_just_a_missing_lease(v):
    with pytest.raises(LeaseError) as e:
        v.get("x' OR '1'='1")
    assert e.value.code == "not_found"
    v.issue(10)
    assert len(v.list_leases()) == 1                        # table intact


# ---- HTTP layer -------------------------------------------------------
@pytest.fixture
def client():
    vault = Vault(clock=Clock())
    app = create_app(vault, TOKEN, sweep_interval=None)
    return vault, app


async def call(app, method, path, json=None, headers=AUTH):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        return await c.request(method, path, json=json, headers=headers)


async def test_http_full_lifecycle(client):
    vault, app = client
    r = await call(app, "POST", "/secrets/issue", {"ttl_seconds": 20})
    assert r.status_code == 201 and "password" in r.json()
    lid = r.json()["lease_id"]
    listing = (await call(app, "GET", "/secrets/leases")).json()
    assert listing[0]["state"] == "active" and "password" not in listing[0]    # never shown again
    assert (await call(app, "POST", f"/secrets/renew/{lid}", {"ttl_seconds": 60})).json()["expires_in"] == 60
    assert (await call(app, "POST", f"/secrets/revoke/{lid}")).json()["state"] == "revoked"
    assert (await call(app, "POST", f"/secrets/renew/{lid}")).status_code == 410
    assert (await call(app, "POST", "/secrets/renew/unknown")).status_code == 404


async def test_http_requires_a_valid_token_on_every_endpoint(client):
    _, app = client
    for headers in ({}, {"Authorization": "Bearer wrong"}, {"Authorization": TOKEN}):
        for method, path in [("POST", "/secrets/issue"), ("GET", "/secrets/leases"),
                             ("POST", "/secrets/renew/x"), ("POST", "/secrets/revoke/x")]:
            r = await call(app, method, path, json={"ttl_seconds": 5} if "issue" in path else None, headers=headers)
            assert r.status_code == 401, (method, path, headers)


async def test_http_rejects_bad_ttl(client):
    _, app = client
    for bad in (0, 99999, "abc", None):
        assert (await call(app, "POST", "/secrets/issue", {"ttl_seconds": bad})).status_code == 422


def test_weak_token_refused_at_startup():
    with pytest.raises(ValueError):
        create_app(Vault(), "short")
    with pytest.raises(ValueError):
        create_app(Vault(), "")
