"""Identical data for both services, so the comparison isolates the protocol."""
from __future__ import annotations

_STATUSES = ["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"]
_SKUS = ["KB-100", "MS-220", "MN-27", "HB-4C", "CB-USBC", "WC-1080"]


def _make(i: int) -> dict:
    items = [{"sku": _SKUS[(i + k) % len(_SKUS)], "qty": 1 + (i + k) % 3, "price_cents": 1999 + 500 * ((i * 7 + k) % 9)}
             for k in range(3 + i % 3)]
    return {"id": i, "customer": f"customer-{i:03d}", "status": _STATUSES[i % len(_STATUSES)], "items": items,
            "total_cents": sum(x["qty"] * x["price_cents"] for x in items),
            "created_at": f"2026-10-{1 + i:02d}T09:{i:02d}:00Z"}


ORDERS: dict[int, dict] = {i: _make(i) for i in range(1, 11)}
