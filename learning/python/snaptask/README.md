# SnapTask: async thumbnail + watermark service

`POST /upload` returns a job id immediately (202); resizing and watermarking happen in the background; the client polls `GET /jobs/{id}` and downloads from `/jobs/{id}/result`.

```bash
pip install -r requirements.txt
pytest                                   # 22 tests
uvicorn app:app --workers 1              # exactly ONE worker, see below
curl -F "file=@photo.png;type=image/png" localhost:8000/upload
curl localhost:8000/jobs/<job_id>
```
Smoke-tested against a real uvicorn process (upload -> pending, poll -> done, download -> 256x171 PNG from a 1200x800 input).

## Layout (the plan's steps)
- `imaging.py`: **step 1, the synchronous core.** `sniff` (header-only check) and `make_thumbnail` (decode, fit within 256 px keeping aspect ratio, never upscale, shadowed text watermark, PNG out). Testable with no HTTP.
- `jobs.py`: **step 2.** `JobStore` with `pending -> processing -> done | failed`, idempotency keys, TTL purge.
- `app.py`: **steps 3-5.** `BackgroundTasks` runs the job; every exception becomes `status: failed` with a generic message (no stack traces or paths leaked); the raw upload is deleted afterwards.
- `ratelimit.py`: **stretch.** Per-IP sliding window (10 uploads / 60 s), 429 with `Retry-After`.

## Security and robustness choices
- Upload size capped at 5 MiB (read with a limit, 413); formats limited to PNG/JPEG/WEBP; pixel count capped at 25 MP against decompression bombs.
- Non-images are rejected up front with 415 and never queued. A **truncated** image passes the header check and fails inside the job, which is what the failed-status path is for (tested).
- Files on disk are named by a server-generated UUID, never the client's filename; job ids in URLs must parse as UUIDs, so `../` tricks 404.
- `Idempotency-Key` on upload returns the same job instead of creating duplicates.
- Finished jobs expire via `purge_expired(ttl)`. **It is not scheduled anywhere yet**; wire it to a periodic task or it only exists as a tested function. The same goes for deleting the corresponding output files.

## What would break in production (the interview answers)
- **Multiple workers/instances**: job state, idempotency keys and the rate limiter are in process memory and the files are on local disk, so a second worker would 404 other workers' jobs. Needs Redis/a database for state and shared object storage for files. That is why the run command says `--workers 1`.
- **Restart loses jobs**: `BackgroundTasks` is in-process and non-durable; a pending job dies with the server. Celery/RQ/SQS with a broker gives durability, retries and horizontal scaling.
- **CPU-bound work in the web process**: the job runs on the server's thread pool, so heavy images compete with request handling. A separate worker pool fixes that.
- Polling is the simplest contract; SSE, WebSockets or a webhook can replace it later.
- No auth, and the rate limiter keys on the socket IP (behind a proxy that is the proxy's IP unless forwarded headers are handled safely).
