# SecretVault: dynamic secrets with TTL leases

A small take on how Vault-style systems hand out **short-lived, unique credentials** instead of one static database password. Each request gets its own username and password with a lease; a sweeper destroys the credential at expiry; leases can be renewed (within a hard cap) or revoked instantly. FastAPI plus SQLite for the leases, and an in-memory "fake database" being protected.

```bash
pip install -r requirements.txt
python demo.py                                   # 5 leases: expiry, renew, revoke, in real time
SECRETVAULT_TOKEN=<16+ chars> python app.py      # API on 127.0.0.1:8451
python -m pytest -q                              # 23 tests
```

## API (every endpoint needs `Authorization: Bearer <token>`)
| endpoint | does |
|---|---|
| `POST /secrets/issue` `{ttl_seconds}` | creates a credential and lease; the password is shown **once** (201) |
| `POST /secrets/renew/{lease_id}` | new expiry = now + ttl, capped at 24 h total age; 404 unknown, **410** if expired or revoked |
| `POST /secrets/revoke/{lease_id}` | kills the credential immediately |
| `GET /secrets/leases` | states and time left, never passwords |

## Design (`vault.py`, `app.py`)
- **Lease first:** `issued -> active -> expired | revoked`. Expiry is recorded as a revoked lease once the sweeper runs.
- **Credentials from `secrets`**, not `random`. The lease table never stores the password; the fake database keeps only a salted scrypt hash and compares in constant time.
- **Sweeper:** an `asyncio` loop revokes every lease past its expiry and drops the credential. This is what makes it *dynamic*.
- **Defence in depth against a dead sweeper:** `connect()` also checks the lease expiry at access time. A test advances the clock with the sweeper never run: the credential still exists physically but login is refused.
- **Renew races:** one atomic `UPDATE ... SET expires_at = MIN(now + ttl, issued_at + cap) WHERE revoked = 0 AND expires_at > now`. Each renewal computes from *now*, so two racing renewals cannot stack, and a dead lease matches no row. A 20-thread test leaves a consistent lease.
- **Revoke** is separate from expiry so an incident does not wait for a TTL.
- **Security rules from AGENTS.md:** all endpoints authenticated (constant-time token comparison, strict `Bearer` scheme, token read from the environment, refused at startup if shorter than 16 characters); parameterised SQL only (a test passes `x' OR '1'='1` as a lease id); TTL validated (1 to 3600, integer, not bool).

## Verified
- 23 tests: credential randomness, issue/connect, no password in the DB, TTL validation, sweeper, expiry without the sweeper, renew/expire/revoke rules, lifetime cap, non-stacking and concurrent renewals, SQL injection, HTTP lifecycle, 401 on every endpoint with a missing, wrong or scheme-less token, weak token refused.
- **Mutation checks, all caught:** removing the access-time TTL check, letting renew ignore revoked/expired state, and removing the lifetime cap.
- **Bug found by a test:** my first auth accepted the raw token without the `Bearer` prefix. Fixed.
- `demo.py` in real time: the 1 s and 2 s leases expired and lost access, the revoked one was cut off at once, the renewed and long ones stayed valid, and 2 credentials remained in the fake database as expected.
- Ran `app.py` as a real server: a wrong token got 401, issue returned 201 with the expected fields (no extras), the lease showed as expired-and-revoked after the sweeper interval, and renewing it returned 410.

## Limits
- The "database" is simulated; there is no real `CREATE USER`. Vault-style revocation also needs the database to tolerate the user disappearing mid-session.
- One process and one static admin token: no per-client identity, policies or audit log, and an in-memory lease DB by default (pass a path for a file).
- Clock skew between vault and database is not handled; lease expiry is only as accurate as the vault's clock.

## Interview answers
- **Why dynamic secrets?** A leak exposes one short lease, not a shared password. You can see who used which credential.
- **Sweeper down for 10 minutes?** Without a second check, leases outlive their TTL. Here the database-side login also checks expiry, so the sweeper only cleans up.
- **Racing renewals:** one conditional atomic update (the same idea as optimistic concurrency), not read-modify-write.
- **AuthN vs AuthZ:** this issues *access* (authorisation provisioning) to callers who have already proved identity (the bearer token).
