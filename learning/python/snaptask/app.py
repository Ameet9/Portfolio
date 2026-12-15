"""SnapTask: upload returns a job id immediately; resizing + watermarking runs in the background.

Run: uvicorn app:app --workers 1     (job state is in-process memory, so exactly ONE worker)
"""
from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse

import imaging
from jobs import DONE, FAILED, PENDING, PROCESSING, JobStore
from ratelimit import SlidingWindowLimiter

MAX_UPLOAD_BYTES = 5 * 1024 * 1024


def create_app(data_dir: str | None = None, store: JobStore | None = None,
               limiter: SlidingWindowLimiter | None = None, processor=imaging.make_thumbnail) -> FastAPI:
    app = FastAPI(title="SnapTask")
    root = Path(data_dir or os.environ.get("SNAPTASK_DIR") or tempfile.mkdtemp(prefix="snaptask-"))
    (root / "in").mkdir(parents=True, exist_ok=True)
    (root / "out").mkdir(parents=True, exist_ok=True)
    jobs = store or JobStore()
    limit = limiter or SlidingWindowLimiter(limit=10, window_s=60)
    app.state.jobs, app.state.root = jobs, root

    def run_job(job_id: str) -> None:
        src, dst = root / "in" / job_id, root / "out" / f"{job_id}.png"
        jobs.update(job_id, status=PROCESSING)
        try:
            dst.write_bytes(processor(src.read_bytes()))
            jobs.update(job_id, status=DONE, result_path=str(dst))
        except Exception as e:                       # never leave a job stuck in pending/processing
            jobs.update(job_id, status=FAILED, error=f"{type(e).__name__}: could not process image")
        finally:
            src.unlink(missing_ok=True)              # raw upload is not kept

    @app.post("/upload", status_code=202)
    async def upload(request: Request, tasks: BackgroundTasks, file: UploadFile = File(...),
                     idempotency_key: str | None = Header(default=None)) -> dict:
        client = request.client.host if request.client else "unknown"
        if not limit.allow(client):
            raise HTTPException(429, "too many uploads; slow down", headers={"Retry-After": "60"})
        data = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, "file too large (max 5 MiB)")
        try:
            imaging.sniff(data)                      # cheap reject of non-images before queuing anything
        except imaging.InvalidImage as e:
            raise HTTPException(415, str(e))
        job, created = jobs.create(str(uuid.uuid4()), idempotency_key)
        if created:                                  # the filename is OUR uuid, never the client's
            (root / "in" / job.job_id).write_bytes(data)
            tasks.add_task(run_job, job.job_id)
        return {"job_id": job.job_id, "status": job.status}

    def find(job_id: str):
        try:
            uuid.UUID(job_id)                        # also blocks path traversal in the URL
        except ValueError:
            raise HTTPException(404, "unknown job")
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(404, "unknown job")
        return job

    @app.get("/jobs/{job_id}")
    def status(job_id: str) -> dict:
        job = find(job_id)
        out: dict = {"job_id": job.job_id, "status": job.status}
        if job.status == DONE:
            out["download_url"] = f"/jobs/{job.job_id}/result"
        if job.status == FAILED:
            out["error"] = job.error
        return out

    @app.get("/jobs/{job_id}/result")
    def result(job_id: str):
        job = find(job_id)
        if job.status != DONE or not job.result_path:
            raise HTTPException(409, f"job is {job.status}")
        return FileResponse(job.result_path, media_type="image/png")

    return app


def __getattr__(name: str):
    if name == "app":
        return create_app()
    raise AttributeError(name)
