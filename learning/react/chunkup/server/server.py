"""Minimal resumable-upload backend (in memory). The server's record of received chunks is the source of truth.

  PUT  /upload/{id}/chunks/{n}   store chunk n (idempotent: re-sending the same index overwrites, never appends)
  GET  /upload/{id}/status       {"received": [sorted chunk indices]}
  POST /upload/{id}/complete     verify every chunk 0..total-1 is present and sizes add up; return size + sha256

Failure injection for demos: CHUNKUP_FAIL_EVERY=7 makes every 7th chunk PUT return 503.
Limits (it is a demo): 8 MiB per chunk, 10,000 chunks per upload, 64 uploads, 1 GiB total in memory.
"""
from __future__ import annotations

import hashlib
import os
import threading

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

ID = r"^[A-Za-z0-9-]{8,64}$"
MAX_CHUNK = 8 * 1024 * 1024
MAX_CHUNKS = 10_000
MAX_UPLOADS = 64
MAX_TOTAL_BYTES = 1024 * 1024 * 1024


class Complete(BaseModel):
    model_config = ConfigDict(extra="forbid")
    total_chunks: int = Field(ge=1, le=MAX_CHUNKS)
    file_size: int = Field(ge=0)


def create_app(fail_every: int | None = None) -> FastAPI:
    every = int(os.environ.get("CHUNKUP_FAIL_EVERY", "0")) if fail_every is None else fail_every
    uploads: dict[str, dict[int, bytes]] = {}
    lock = threading.Lock()
    counter = {"puts": 0}
    app = FastAPI(title="chunkup server")
    app.state.uploads = uploads

    def check_id(upload_id: str) -> None:
        import re
        if not re.match(ID, upload_id):
            raise HTTPException(422, "bad upload id")

    @app.put("/upload/{upload_id}/chunks/{index}")
    async def put_chunk(upload_id: str, index: int, request: Request) -> dict:
        check_id(upload_id)
        if not 0 <= index < MAX_CHUNKS:
            raise HTTPException(422, "chunk index out of range")
        declared = request.headers.get("content-length")
        if declared is not None and declared.isdigit() and int(declared) > MAX_CHUNK:
            raise HTTPException(413, "chunk too large")
        data = await request.body()
        if len(data) > MAX_CHUNK:
            raise HTTPException(413, "chunk too large")
        with lock:
            counter["puts"] += 1
            if every and counter["puts"] % every == 0:
                raise HTTPException(503, "injected failure")
            if upload_id not in uploads and len(uploads) >= MAX_UPLOADS:
                raise HTTPException(429, "too many concurrent uploads")
            parts = uploads.setdefault(upload_id, {})
            used = sum(len(b) for u in uploads.values() for b in u.values()) - len(parts.get(index, b""))
            if used + len(data) > MAX_TOTAL_BYTES:
                raise HTTPException(507, "server storage full")
            parts[index] = data
        return {"index": index, "size": len(data)}

    @app.get("/upload/{upload_id}/status")
    def status(upload_id: str) -> dict:
        check_id(upload_id)
        with lock:
            return {"received": sorted(uploads.get(upload_id, {}))}

    @app.post("/upload/{upload_id}/complete")
    def complete(upload_id: str, body: Complete) -> dict:
        check_id(upload_id)
        with lock:
            parts = uploads.get(upload_id, {})
            missing = [i for i in range(body.total_chunks) if i not in parts]
            if missing:
                raise HTTPException(409, {"detail": "missing chunks", "missing": missing[:50]})
            size = sum(len(parts[i]) for i in range(body.total_chunks))
            if size != body.file_size:
                raise HTTPException(409, {"detail": "size mismatch", "expected": body.file_size, "got": size})
            h = hashlib.sha256()
            for i in range(body.total_chunks):
                h.update(parts[i])
        return {"size": size, "sha256": h.hexdigest()}

    return app
