import os
import threading
import time

import redis
from fastapi import FastAPI, HTTPException

from .cache import ShieldedCache

app = FastAPI(title="Cache Shield")
_kv = redis.Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"), decode_responses=True)
SLOW_DB_DELAY_S = float(os.getenv("DB_DELAY_S", "2"))

_calls = 0
_calls_lock = threading.Lock()


def slow_db_get_product(product_id: int) -> dict:
    global _calls
    with _calls_lock:
        _calls += 1
    time.sleep(SLOW_DB_DELAY_S)
    return {"id": product_id, "name": f"Product {product_id}", "price_cents": 1000 + product_id}


def _cache(protect: bool) -> ShieldedCache:
    return ShieldedCache(_kv, protect=protect)


@app.get("/products/{product_id}")
def get_product(product_id: int, protect: bool = True) -> dict:
    if product_id < 1:
        raise HTTPException(422, "product_id must be >= 1")
    return _cache(protect).get_or_load(f"product:{product_id}", lambda: slow_db_get_product(product_id))


@app.delete("/products/{product_id}/cache", status_code=204)
def invalidate(product_id: int) -> None:
    _cache(True).invalidate(f"product:{product_id}")


@app.get("/stats")
def stats() -> dict:
    return {"db_calls": _calls}


@app.post("/stats/reset", status_code=204)
def reset() -> None:
    global _calls
    with _calls_lock:
        _calls = 0
