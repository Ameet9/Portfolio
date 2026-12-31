from fastapi import FastAPI, HTTPException

from dripshape import Shaper


def create_app(shaper: Shaper) -> FastAPI:
    app = FastAPI()

    @app.get("/work")
    async def work() -> dict[str, bool]:
        if not await shaper.acquire():
            raise HTTPException(status_code=429, detail="shaper queue full", headers={"Retry-After": "1"})
        return {"ok": True}

    return app
