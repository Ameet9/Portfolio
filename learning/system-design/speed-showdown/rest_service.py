from fastapi import FastAPI, HTTPException

from data import ORDERS

app = FastAPI()


@app.get("/orders/{order_id}")
def get_order(order_id: int) -> dict:
    order = ORDERS.get(order_id)
    if order is None:
        raise HTTPException(404, "order not found")
    return order
