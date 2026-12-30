"""Needs a Postgres. Set TW_TEST_DSN (e.g. the PGlite socket server, or docker-compose Postgres) or tests are SKIPPED."""
import os
import pathlib
import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient

from tenantwall import Settings, create_app, tenant_tx

DSN = os.environ.get("TW_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="set TW_TEST_DSN to a Postgres DSN to run")

A, B = str(uuid.uuid4()), str(uuid.uuid4())
TOK_A, TOK_B = "token-for-tenant-A-0001", "token-for-tenant-B-0002"


def raw():
    return psycopg.connect(DSN, autocommit=True)


@pytest.fixture(scope="module")
def db():
    with raw() as c:
        c.execute("DROP TABLE IF EXISTS documents, documents_naive CASCADE")
        c.execute((pathlib.Path(__file__).parent / "schema.sql").read_text())
    return True


@pytest.fixture()
def seeded(db):
    with raw() as c:
        c.execute("TRUNCATE documents, documents_naive")
    s = Settings(DSN, {TOK_A: A, TOK_B: B})
    cl = TestClient(create_app(s))
    ids = {}
    for name, tok in (("A", TOK_A), ("B", TOK_B)):
        for i in range(3):
            r = cl.post("/documents", json={"title": f"{name}-doc-{i}", "body": f"secret of {name}"}, headers={"Authorization": f"Bearer {tok}"})
            assert r.status_code == 201
            ids[f"{name}{i}"] = r.json()["id"]
    return cl, ids, s


def h(tok): return {"Authorization": f"Bearer {tok}"}


def test_each_tenant_lists_only_its_own_rows(seeded):
    cl, ids, _ = seeded
    a = cl.get("/documents", headers=h(TOK_A)).json()
    b = cl.get("/documents", headers=h(TOK_B)).json()
    assert {d["title"] for d in a} == {"A-doc-0", "A-doc-1", "A-doc-2"}
    assert {d["title"] for d in b} == {"B-doc-0", "B-doc-1", "B-doc-2"}


def test_guessing_another_tenants_id_is_indistinguishable_from_missing(seeded):
    cl, ids, _ = seeded
    stolen = cl.get(f"/documents/{ids['B0']}", headers=h(TOK_A))
    missing = cl.get(f"/documents/{uuid.uuid4()}", headers=h(TOK_A))
    assert stolen.status_code == missing.status_code == 404
    assert stolen.json() == missing.json()
    assert "secret of B" not in stolen.text


def test_cannot_delete_another_tenants_row(seeded):
    cl, ids, _ = seeded
    assert cl.delete(f"/documents/{ids['B1']}", headers=h(TOK_A)).status_code == 404
    assert cl.get(f"/documents/{ids['B1']}", headers=h(TOK_B)).status_code == 200


def test_client_cannot_choose_the_tenant_on_insert(seeded):
    cl, ids, _ = seeded
    r = cl.post("/documents", json={"title": "x", "tenant_id": B}, headers=h(TOK_A))   # extra field ignored
    new = r.json()["id"]
    assert cl.get(f"/documents/{new}", headers=h(TOK_A)).status_code == 200
    assert cl.get(f"/documents/{new}", headers=h(TOK_B)).status_code == 404


def test_database_rejects_writing_into_another_tenant_even_if_app_code_tries(seeded):
    _, _, s = seeded
    with psycopg.connect(DSN) as conn:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):                  # RLS WITH CHECK violation
            with tenant_tx(conn, uuid.UUID(A), s.app_role) as cur:
                cur.execute("INSERT INTO documents (tenant_id, title) VALUES (%s, 'planted')", (B,))


def test_database_blocks_a_buggy_query_with_no_filter(seeded):
    """The point of RLS: an app bug (SELECT * with no WHERE) still only sees one tenant."""
    _, _, s = seeded
    with psycopg.connect(DSN) as conn, tenant_tx(conn, uuid.UUID(A), s.app_role) as cur:
        cur.execute("SELECT count(*), count(DISTINCT tenant_id) FROM documents")
        assert cur.fetchone() == (3, 1)


def test_fail_closed_when_tenant_not_set(seeded):
    _, _, s = seeded
    with psycopg.connect(DSN) as conn, conn.transaction(), conn.cursor() as cur:
        cur.execute(f'SET LOCAL ROLE "{s.app_role}"')
        cur.execute("SELECT count(*) FROM documents")
        assert cur.fetchone() == (0,)                  # forgot to set the tenant -> nothing, not everything
        with pytest.raises(psycopg.errors.Error):      # and inserting without one fails (NULL tenant)
            cur.execute("INSERT INTO documents (title) VALUES ('orphan')")


def test_tenant_identity_does_not_leak_across_requests_on_the_same_connection(seeded):
    """Pooling hazard: set_config(..., true) is transaction-local, so the next user of the connection starts clean."""
    _, _, s = seeded
    with psycopg.connect(DSN) as conn:
        with tenant_tx(conn, uuid.UUID(A), s.app_role) as cur:
            cur.execute("SELECT count(*) FROM documents"); assert cur.fetchone() == (3,)
        with conn.transaction(), conn.cursor() as cur:
            cur.execute(f'SET LOCAL ROLE "{s.app_role}"')
            cur.execute("SELECT count(*) FROM documents"); assert cur.fetchone() == (0,)


def test_hostile_tenant_value_is_just_data(seeded):
    _, _, s = seeded
    with psycopg.connect(DSN) as conn:
        with pytest.raises(psycopg.errors.Error):      # not a uuid -> rejected by the cast, no injection possible
            with conn.transaction(), conn.cursor() as cur:
                cur.execute(f'SET LOCAL ROLE "{s.app_role}"')
                cur.execute("SELECT set_config('app.tenant_id', %s, true)", ("x'; DROP TABLE documents; --",))
                cur.execute("SELECT count(*) FROM documents")
    with raw() as c:
        assert c.execute("SELECT count(*) FROM information_schema.tables WHERE table_name='documents'").fetchone() == (1,)


def test_superuser_connection_BYPASSES_rls_unless_role_is_dropped(seeded):
    """Documents the classic pitfall: connecting as superuser/owner-with-BYPASSRLS defeats RLS. This is why the app
    runs `SET LOCAL ROLE tw_app` (or connects as that role)."""
    with raw() as c:
        total = c.execute("SELECT count(*) FROM documents").fetchone()[0]
        is_super = c.execute("SELECT rolsuper FROM pg_roles WHERE rolname = current_user").fetchone()[0]
    if not is_super:
        pytest.skip("test connection is not a superuser")
    assert total == 6                                   # everything visible: RLS did NOT protect the superuser


def test_naive_route_leaks_and_rls_route_does_not(seeded):
    cl, ids, s = seeded
    app = create_app(s); app.state.mount_naive(); cl2 = TestClient(app)
    with raw() as c:
        c.execute("INSERT INTO documents_naive (id, tenant_id, title, body) VALUES (%s, %s, 'B payroll', 'secret of B')", (ids["B0"], B))
    leak = cl2.get(f"/naive/docs/{ids['B0']}", headers=h(TOK_A))              # tenant A reads tenant B's row
    assert leak.status_code == 200 and leak.json()["tenant_id"] == B
    safe = cl2.get(f"/documents/{ids['B0']}", headers=h(TOK_A))
    assert safe.status_code == 404


def test_authentication_required(seeded):
    cl, ids, _ = seeded
    assert cl.get("/documents").status_code == 401
    assert cl.get("/documents", headers={"Authorization": "Bearer nope-nope-nope-nope"}).status_code == 401
    assert cl.get("/documents", headers={"Authorization": TOK_A}).status_code == 401      # missing scheme


def test_input_validation(seeded):
    cl, ids, _ = seeded
    assert cl.post("/documents", json={"title": ""}, headers=h(TOK_A)).status_code == 422
    assert cl.post("/documents", json={"title": "x" * 201}, headers=h(TOK_A)).status_code == 422
    assert cl.get("/documents/not-a-uuid", headers=h(TOK_A)).status_code == 422


def test_settings_validation():
    with pytest.raises(ValueError): Settings("x", {"short": A})
    with pytest.raises(ValueError): Settings("x", {TOK_A: "not-a-uuid"})
    with pytest.raises(ValueError): Settings("x", {TOK_A: A}, app_role='tw_app"; DROP TABLE documents; --')
