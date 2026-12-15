import hashlib

import pytest
from fastapi.testclient import TestClient

from server import MAX_CHUNK, create_app

UID = "11111111-2222-3333-4444-555555555555"


@pytest.fixture
def c(): return TestClient(create_app(fail_every=0))


def put(c, i, data, uid=UID): return c.put(f"/upload/{uid}/chunks/{i}", content=data)


def test_chunks_are_idempotent_and_status_reports_what_was_received(c):
    assert c.get(f"/upload/{UID}/status").json() == {"received": []}
    put(c, 2, b"cc"); put(c, 0, b"aa"); put(c, 0, b"aa")                     # duplicate delivery
    assert c.get(f"/upload/{UID}/status").json() == {"received": [0, 2]}
    assert len(c.app.state.uploads[UID]) == 2                                 # not appended twice


def test_complete_verifies_presence_and_size_and_returns_the_hash_of_the_assembled_file(c):
    parts = [b"hello ", b"chunked ", b"world"]
    for i in (2, 0, 1): put(c, i, parts[i])                                    # arrival order does not matter
    r = c.post(f"/upload/{UID}/complete", json={"total_chunks": 3, "file_size": 19})
    assert r.status_code == 200 and r.json()["sha256"] == hashlib.sha256(b"".join(parts)).hexdigest()


def test_complete_reports_missing_chunks_and_size_mismatch(c):
    put(c, 0, b"aa"); put(c, 2, b"cc")
    r = c.post(f"/upload/{UID}/complete", json={"total_chunks": 3, "file_size": 4})
    assert r.status_code == 409 and r.json()["detail"]["missing"] == [1]
    put(c, 1, b"bb")
    assert c.post(f"/upload/{UID}/complete", json={"total_chunks": 3, "file_size": 99}).status_code == 409


def test_input_validation(c):
    assert put(c, 0, b"x", uid="../etc").status_code in (404, 422)
    assert put(c, 0, b"x", uid="short").status_code == 422
    assert c.put(f"/upload/{UID}/chunks/10000", content=b"x").status_code == 422
    assert c.put(f"/upload/{UID}/chunks/-1", content=b"x").status_code == 422
    assert put(c, 0, b"x" * (MAX_CHUNK + 1)).status_code == 413
    assert c.post(f"/upload/{UID}/complete", json={"total_chunks": 0, "file_size": 0}).status_code == 422
    assert c.post(f"/upload/{UID}/complete", json={"total_chunks": 1, "file_size": 0, "x": 1}).status_code == 422


def test_failure_injection_hits_every_nth_put_only():
    c = TestClient(create_app(fail_every=3))
    codes = [put(c, i, b"x").status_code for i in range(6)]
    assert codes == [200, 200, 503, 200, 200, 503]
