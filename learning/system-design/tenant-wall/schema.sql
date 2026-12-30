-- TenantWall schema. Idempotent enough for a fresh database; run as the OWNER (migration) role.

-- The role the application uses at request time. NOLOGIN here so the same file works on a superuser-only
-- test server; in production give it LOGIN and connect as it directly (then SET ROLE is unnecessary).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tw_app') THEN CREATE ROLE tw_app NOLOGIN NOBYPASSRLS; END IF;
END $$;

-- ── Protected table ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS documents (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT NULLIF(current_setting('app.tenant_id', true), '')::uuid,
  title     text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  body      text NOT NULL DEFAULT '' CHECK (length(body) <= 10000)
);
CREATE INDEX IF NOT EXISTS documents_tenant_idx ON documents (tenant_id);

ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE  ROW LEVEL SECURITY;      -- the table owner is filtered too

-- One policy covers SELECT/UPDATE/DELETE (USING) and INSERT/UPDATE (WITH CHECK).
-- current_setting(..., true) returns NULL when unset -> NULL = tenant_id is never true -> FAIL CLOSED.
DROP POLICY IF EXISTS tenant_isolation ON documents;
CREATE POLICY tenant_isolation ON documents
  USING      (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO tw_app;

-- ── The vulnerable twin: same data, NO row level security. Used only to demonstrate the leak. ─────────
CREATE TABLE IF NOT EXISTS documents_naive (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT ''
);
GRANT SELECT, INSERT ON documents_naive TO tw_app;
