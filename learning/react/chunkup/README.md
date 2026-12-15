# ChunkUp: a resumable chunked file uploader (React + a tiny FastAPI server)

Slices a file into chunks, uploads 3 at a time, retries each chunk with backoff, and can **resume after a pause, a failure or a page reload**, sending only what the server doesn't already have.

```bash
# terminal 1: the demo backend (in memory)
cd server && pip install fastapi uvicorn pytest httpx && python -m uvicorn --factory server:create_app --port 8300
#   add CHUNKUP_FAIL_EVERY=7 to make every 7th chunk request return 503 (to watch retries)
# terminal 2: the UI
npm install && npm run dev        # proxies /upload to :8300; add ?chunk=262144 for smaller chunks
npm test                          # 22 tests      (cd server && python -m pytest -q: 5 tests)
```

## How it fits together
| Piece | File | Notes |
|---|---|---|
| State machine | `lib/reducer.ts` | `useReducer`: per-chunk `pending/uploading/done/failed` plus a phase; every transition is a pure function and unit-tested |
| Worker pool | `lib/pool.ts` | at most N in flight; the next item is pulled the moment a lane frees up (not batches of N that wait for the slowest) |
| Retry | `lib/retry.ts` | 3 attempts, waits 1 s then 2 s (+/-20% jitter so a fleet of clients doesn't retry in lockstep); **only** network errors, 408, 429, 5xx are retried. A 413 or 422 would fail forever, so it fails at once |
| API | `lib/api.ts` | `PUT /upload/{id}/chunks/{n}`, `GET .../status`, `POST .../complete`; validates the status response shape |
| Session | `lib/session.ts` | what survives a reload (validated on read) |
| Hook | `hooks/useUploader.ts` | orchestration, AbortController for pause/cancel/unmount |
| Server | `server/server.py` | idempotent chunk store, status, verification with SHA-256; size limits; optional failure injection |

## Resume, and why the server is the source of truth
Before sending anything, the client asks `GET /status` and **reconciles in both directions**: chunks the server has are marked done, and chunks the client thought were done but the server lost go back to pending. After the last chunk, `POST /complete` makes the server check that every index is present and the byte count matches; if it says 409, the client re-asks and re-sends only the gaps (once). Chunk PUTs are idempotent, so a duplicate delivery overwrites instead of appending.

**A browser cannot persist a `File`.** After a reload the app can only remember the upload id and say "Unfinished upload of X: choose the same file again". It recognises the same file by name + size + lastModified + chunk size and reuses the id. A different file gets a new id.

## Verified
- **22 unit/integration tests:** concurrency never exceeds 3 and every chunk is sent exactly once; lanes stay full; abort stops new work; backoff is exactly 1000/2000 ms; 4xx and aborts aren't retried; a flaky chunk succeeds on attempt 3; a dead chunk ends in `failed` while the rest finish, and Resume sends only that chunk; pause aborts in-flight requests and resume never re-sends stored chunks; reload resumes with the saved id and sends only the gaps; a different file doesn't inherit the session; the 409 re-sync path; the 10,000-chunk limit; a dead status endpoint ends in `failed` with a message; cancel clears the session; unmount stops uploading. Mutation check: removing the "skip what the server has" filter makes exactly the three resume tests fail.
- **Real browser, real server** (headless Chrome, 12.6 MB random file, 256 KiB chunks = 49 chunks, server returning 503 on every 7th chunk request):
  - Full upload: 57 PUTs (49 ok, 8 injected 503s retried), done in 5.6 s, and the **server's SHA-256 equals the local file's SHA-256**.
  - Reload at 7/49 shown (the server had actually stored 11), pick the same file again: 45 PUTs, of which 38 succeeded, which is exactly the 38 missing chunks (+7 injected failures retried). Hash matched again.
- Note: the demo server's failure injection counts every chunk request globally (not per upload), so exact retry counts depend on request order.

## Decisions and limits
- 1 MiB default chunks, 3 in flight (browsers allow ~6 connections per origin; leave headroom).
- Retries use `fetch` network errors (`TypeError`) as retryable; a `Pause` aborts in-flight requests, and those chunks go back to pending.
- The server keeps everything in memory (limits: 8 MiB/chunk, 10,000 chunks, 64 uploads, 1 GiB total) and never expires abandoned uploads. A real one would stream chunks to disk or S3 multipart (presigned URLs, so the bytes skip your server), expire stale uploads, and authenticate: there is **no auth** here, and upload ids are unguessable only if the client makes them so (`crypto.randomUUID`).
- No cancel endpoint on the server (cancel only clears the client session; the stored chunks linger until restart).
- Large files: `file.slice()` is lazy and only one chunk per lane is in memory, so a multi-GB file does not load fully; I tested 12.6 MB, not GBs. The UI draws at most 600 chunk cells.
- Not tested: Safari/Firefox, touch devices, a file modified between pause and resume (the name/size/mtime match would reject a changed file, but nothing re-hashes content).
