"""FastAPI face of one CacheNode. Run two copies on two ports against the same DB file + Redis:
    CW_NAME=A CW_PORT=8001 python app.py     CW_NAME=B CW_PORT=8002 python app.py
(Docker Compose was the plan's suggestion; neither Docker nor Redis is installed here, see README.)"""
from __future__ import annotations

import os
from typing import Optional

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from cachewave import CacheNode


class PriceIn(BaseModel):
    price: float = Field(gt=0, lt=1_000_000)


def create_app(node: CacheNode, admin_token: Optional[str] = None) -> FastAPI:
    api = FastAPI(title=f"cachewave-{node.name}")

    @api.get("/product/{pid}")
    def get_product(pid: int) -> dict:
        value, status = node.get(pid)
        if value is None:
            raise HTTPException(404, "not found")
        return {"instance": node.name, "cache": status, "product": value}

    @api.put("/product/{pid}")
    def put_product(pid: int, body: PriceIn, x_admin_token: Optional[str] = Header(default=None)) -> dict:
        if admin_token is not None and x_admin_token != admin_token:
            raise HTTPException(403, "writes require X-Admin-Token")
        value = node.update_price(pid, body.price)
        if value is None:
            raise HTTPException(404, "not found")
        return {"instance": node.name, "product": value}

    @api.get("/stats")
    def stats() -> dict:
        s = node.stats
        return {"instance": node.name, **s.__dict__, "cached": sorted(node.cached_ids())}
    return api


if __name__ == "__main__":
    import redis, uvicorn
    from cachewave import ProductDb
    db = ProductDb(os.environ.get("CW_DB", "cachewave.db"), read_delay=0.5); db.seed(100)
    node = CacheNode(os.environ.get("CW_NAME", "A"), db, redis.Redis(host=os.environ.get("REDIS_HOST", "127.0.0.1"), port=int(os.environ.get("REDIS_PORT", "6379"))),
                     ttl=float(os.environ.get("CW_TTL", "30"))).start()
    uvicorn.run(create_app(node, os.environ.get("CW_ADMIN_TOKEN")), host="127.0.0.1", port=int(os.environ.get("CW_PORT", "8001")))
