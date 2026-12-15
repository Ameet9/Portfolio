import asyncio
import os
import random

from fastapi import FastAPI, HTTPException, Response
from prometheus_client import CONTENT_TYPE_LATEST, REGISTRY, generate_latest

from .metrics import Metrics

app = FastAPI(title="Glass Box")
metrics = Metrics(REGISTRY)
app.middleware("http")(metrics.middleware)

ORDERS = {i: {"id": i, "item": f"item-{i}", "qty": i % 5 + 1} for i in range(1, 51)}
FLAKY_FAILURE_RATE = float(os.getenv("FLAKY_FAILURE_RATE", "0.5"))


@app.get("/orders")
async def list_orders() -> list[dict]:
    await asyncio.sleep(random.uniform(0.005, 0.05))
    return list(ORDERS.values())[:10]


@app.get("/orders/{order_id}")
async def get_order(order_id: int) -> dict:
    await asyncio.sleep(random.uniform(0.005, 0.1))
    if order_id not in ORDERS:
        raise HTTPException(404, "order not found")
    return ORDERS[order_id]


@app.get("/flaky")
async def flaky() -> dict:
    """Fails with 500 at FLAKY_FAILURE_RATE; slow tail occasionally. Drives the alert."""
    if random.random() < 0.1:
        await asyncio.sleep(random.uniform(0.5, 1.0))
    if random.random() < FLAKY_FAILURE_RATE:
        raise HTTPException(500, "simulated failure")
    return {"ok": True}


@app.get("/metrics")
def metrics_endpoint() -> Response:
    return Response(generate_latest(REGISTRY), media_type=CONTENT_TYPE_LATEST)
