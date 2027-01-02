"""Tiny FastAPI service used as the thing to containerise. numpy is a realistic heavy dependency:
it is used when installed and the service falls back to pure Python otherwise."""
from __future__ import annotations

import math

from fastapi import FastAPI, HTTPException

try:  # numpy is in requirements.txt (that is what makes the image big); not needed for the tests
    import numpy as np
except ImportError:  # pragma: no cover - exercised only where numpy is absent
    np = None

app = FastAPI()
MAX_VALUES = 10_000


def summarize(values: list[float]) -> dict:
    n = len(values)
    if np is not None:
        a = np.asarray(values, dtype=float)
        return {"n": n, "mean": float(a.mean()), "std": float(a.std())}
    mean = math.fsum(values) / n
    return {"n": n, "mean": mean, "std": math.sqrt(math.fsum((v - mean) ** 2 for v in values) / n)}


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/stats")
def stats(values: list[float]) -> dict:
    if not values:
        raise HTTPException(422, "values must not be empty")
    if len(values) > MAX_VALUES:
        raise HTTPException(413, f"at most {MAX_VALUES} values")
    if not all(math.isfinite(v) for v in values):
        raise HTTPException(422, "values must be finite")
    return summarize(values)
