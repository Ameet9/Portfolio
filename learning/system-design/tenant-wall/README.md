# TenantWall — tenant isolation enforced by the database (Postgres RLS)

A multi-tenant API where a forgotten `WHERE tenant_id = ?` **cannot** leak another customer's data, because the
database adds the filter itself.

## How it works
1. `Authorization: Bearer <token>` → tenant id, looked up **server-side** (constant-time compare). The client never sends a tenant id.
2. One transaction per request: `SET LOCAL ROLE tw_app` then `set_config('app.tenant_id', $1, true)` (parameterised, transaction-local).
3. Business SQL has no tenant filter. The policy `tenant_id = current_setting('app.tenant_id', true)::uuid` is applied by Postgres to SELECT/UPDATE/DELETE (`USING`) and INSERT/UPDATE (`WITH CHECK`).
4. `FORCE ROW LEVEL SECURITY` makes even the table owner subject to it. Unset tenant → `NULL` → **zero rows (fail closed)**.
5. Cross-tenant ids return the same 404 as missing ids (no existence oracle).

## Comparison
| Model | Isolation | Cost / ops | Weak point |
|---|---|---|---|
| Shared table + `WHERE tenant_id` | app code only | cheapest | one missed filter = breach (`/naive/...` demo) |
| **Shared table + RLS (this)** | enforced by DB | cheap; one schema, one migration | superuser/BYPASSRLS roles skip it; policy cost on every query; noisy neighbours |
| Schema per tenant | namespace | migrations × N tenants | catalog bloat at thousands of tenants |
| Database per tenant | strongest, per-tenant backup/restore | connection and ops cost × N | fleet management |

## Pitfalls covered by tests
- **Superuser bypasses RLS** (test documents it) → the app drops to `tw_app` per transaction, or connect as that role in production.
- **Connection pooling:** `SET LOCAL`/`set_config(...,true)` die at commit, so a pooled connection cannot carry tenant A into B's request.
- Role names can't be bind parameters → strictly validated by regex.
- Needs an index on `tenant_id` (included).

## Run
```
# real Postgres:   POSTGRES_PASSWORD=... docker compose up -d
pip install -r requirements.txt
TW_TEST_DSN="host=... user=... dbname=..." pytest
# serve: DATABASE_URL=... TENANT_TOKENS="<token>:<tenant-uuid>,..." uvicorn --factory tenantwall:app_from_env
```

## Verification (honest)
- 14 tests pass against **PGlite 0.6.4 (Postgres 19 compiled to WASM)** through `pglite-socket` with psycopg. **Not run on a real Postgres server** — this machine has no Docker/Postgres; `docker-compose.yml` is provided but untested.
- Mutation checks: policy `USING (true)` → 10 failures; session-wide instead of transaction-local setting → 2 failures; skipping `SET LOCAL ROLE` → 9 failures. Removing `WITH CHECK` **survives**, correctly: Postgres reuses `USING` as the check when it is absent (equivalent mutant).
- PGlite is a single backend, so concurrent-request behaviour was not exercised.
- Not included: token issuance/rotation (tokens come from env), migrations tooling, per-tenant rate limits.
