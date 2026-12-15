"""Deliberately slow origin ("the database"). Counts how many requests actually reach it."""
import asyncio
import os

from fastapi import FastAPI, HTTPException

DELAY_S = float(os.environ.get("ORIGIN_DELAY", "2"))

app = FastAPI()
hits = {"product": 0}


@app.get("/product/{product_id}")
async def product(product_id: int) -> dict:
    if not 0 < product_id < 1_000_000:
        raise HTTPException(422, "bad id")
    hits["product"] += 1
    await asyncio.sleep(DELAY_S)                 # the slow query; async so concurrent requests overlap
    return {"id": product_id, "name": f"Product {product_id}", "price_cents": 1999 + product_id}


@app.get("/_stats")
def stats() -> dict:
    return dict(hits)


@app.post("/_reset")
def reset() -> dict:
    hits["product"] = 0
    return dict(hits)
