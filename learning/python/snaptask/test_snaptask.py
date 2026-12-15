import io
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image

import imaging
from app import MAX_UPLOAD_BYTES, create_app
from jobs import DONE, FAILED, JobStore
from ratelimit import SlidingWindowLimiter


def png_bytes(size=(800, 400), color=(0, 0, 255), fmt="PNG") -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format=fmt)
    return buf.getvalue()


def post(c, data, name="x.png", ctype="image/png", **kw):
    return c.post("/upload", files={"file": (name, data, ctype)}, **kw)


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(str(tmp_path)))


# ---- step 1: the pure function ----
def test_thumbnail_fits_keeps_aspect_and_never_upscales():
    out = Image.open(io.BytesIO(imaging.make_thumbnail(png_bytes((800, 400)))))
    assert out.size == (256, 128)
    small = Image.open(io.BytesIO(imaging.make_thumbnail(png_bytes((40, 20)))))
    assert small.size == (40, 20)


def test_watermark_changes_pixels_in_the_corner_only():
    plain = Image.open(io.BytesIO(imaging.make_thumbnail(png_bytes((256, 256)), watermark=" "))).convert("RGB")
    marked = Image.open(io.BytesIO(imaging.make_thumbnail(png_bytes((256, 256)), watermark="SnapTask"))).convert("RGB")
    assert plain.getpixel((5, 5)) == marked.getpixel((5, 5))
    corner = [(x, y) for x in range(150, 256) for y in range(220, 256)]
    assert any(plain.getpixel(p) != marked.getpixel(p) for p in corner)


@pytest.mark.parametrize("fmt", ["PNG", "JPEG", "WEBP"])
def test_accepts_allowed_formats(fmt):
    assert imaging.make_thumbnail(png_bytes(fmt=fmt))


def test_rejects_garbage_and_unsupported_format():
    with pytest.raises(imaging.InvalidImage):
        imaging.sniff(b"not an image")
    buf = io.BytesIO(); Image.new("RGB", (4, 4)).save(buf, format="GIF")
    with pytest.raises(imaging.InvalidImage):
        imaging.sniff(buf.getvalue())


# ---- steps 2-4: async flow ----
def test_upload_returns_job_id_then_status_then_result(client):
    r = post(client, png_bytes())
    assert r.status_code == 202
    job_id = r.json()["job_id"]
    uuid.UUID(job_id)
    s = client.get(f"/jobs/{job_id}").json()
    assert s["status"] == "done" and s["download_url"] == f"/jobs/{job_id}/result"
    img = client.get(s["download_url"])
    assert img.status_code == 200 and img.headers["content-type"] == "image/png"
    assert Image.open(io.BytesIO(img.content)).size == (256, 128)


def test_response_is_returned_before_work_and_job_passes_through_processing(tmp_path):
    seen = {}
    store = JobStore()

    def slow_processor(data):
        seen["statuses"] = [j.status for j in store._jobs.values()]
        return imaging.make_thumbnail(data)

    c = TestClient(create_app(str(tmp_path), store=store, processor=slow_processor))
    r = post(c, png_bytes())
    assert r.json()["status"] == "pending"            # what the client was told immediately
    assert seen["statuses"] == ["processing"]         # and what the worker saw when it ran
    assert c.get(f"/jobs/{r.json()['job_id']}").json()["status"] == "done"


def test_raw_upload_is_deleted_after_processing(client):
    post(client, png_bytes())
    assert list((client.app.state.root / "in").iterdir()) == []
    assert len(list((client.app.state.root / "out").iterdir())) == 1


# ---- step 5: failure handling ----
def test_processor_crash_marks_job_failed_with_generic_message(tmp_path):
    def boom(_):
        raise RuntimeError("secret internal path /srv/x")
    c = TestClient(create_app(str(tmp_path), processor=boom))
    jid = post(c, png_bytes()).json()["job_id"]
    s = c.get(f"/jobs/{jid}").json()
    assert s["status"] == FAILED and "secret" not in s["error"] and "download_url" not in s
    assert c.get(f"/jobs/{jid}/result").status_code == 409


def test_truncated_image_passes_sniff_but_fails_in_the_job(client):
    data = png_bytes((600, 600))
    cut = data[: len(data) // 2]
    imaging.sniff(cut)                                   # header is fine
    jid = post(client, cut).json()["job_id"]
    assert client.get(f"/jobs/{jid}").json()["status"] == FAILED


# ---- input validation / abuse ----
def test_non_image_is_415_and_nothing_is_queued(client):
    r = post(client, b"hello", name="a.png")
    assert r.status_code == 415 and client.app.state.jobs._jobs == {}


def test_oversize_upload_is_413(client):
    assert post(client, b"0" * (MAX_UPLOAD_BYTES + 1)).status_code == 413


def test_missing_file_is_422(client):
    assert client.post("/upload").status_code == 422


def test_client_filename_is_never_used_on_disk(client):
    post(client, png_bytes(), name="../../evil.png")
    names = [p.name for p in (client.app.state.root / "out").iterdir()]
    assert all(n.endswith(".png") and uuid.UUID(n[:-4]) for n in names)
    assert not (client.app.state.root.parent / "evil.png").exists()


@pytest.mark.parametrize("bad", ["../etc/passwd", "not-a-uuid", "00000000-0000-0000-0000-000000000000"])
def test_unknown_or_malicious_job_ids_are_404(client, bad):
    assert client.get(f"/jobs/{bad}").status_code == 404
    assert client.get(f"/jobs/{bad}/result").status_code == 404


def test_rate_limit_returns_429_with_retry_after(tmp_path):
    t = [0.0]
    lim = SlidingWindowLimiter(2, 60, clock=lambda: t[0])
    c = TestClient(create_app(str(tmp_path), limiter=lim))
    assert [post(c, png_bytes()).status_code for _ in range(3)] == [202, 202, 429]
    t[0] = 61
    assert post(c, png_bytes()).status_code == 202


def test_idempotency_key_dedupes_uploads(client):
    a = post(client, png_bytes(), headers={"Idempotency-Key": "k1"}).json()
    b = post(client, png_bytes(), headers={"Idempotency-Key": "k1"}).json()
    assert a["job_id"] == b["job_id"] and len(list((client.app.state.root / "out").iterdir())) == 1


# ---- cleanup / store ----
def test_ttl_purge_removes_only_old_finished_jobs():
    t = [0.0]
    store = JobStore(clock=lambda: t[0])
    old, _ = store.create("old"); store.update("old", status=DONE)
    pending, _ = store.create("pending")
    t[0] = 1000
    fresh, _ = store.create("fresh"); store.update("fresh", status=DONE)
    removed = store.purge_expired(ttl_s=500)
    assert [j.job_id for j in removed] == ["old"]
    assert store.get("old") is None and store.get("pending") and store.get("fresh")


def test_limiter_is_per_client():
    lim = SlidingWindowLimiter(1, 60, clock=lambda: 0.0)
    assert lim.allow("a") and not lim.allow("a") and lim.allow("b")
