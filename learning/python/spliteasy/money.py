"""Money is integer paise everywhere; floats never touch an amount."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation


def parse_rupees(text: str) -> int:
    try:
        d = Decimal(text)
    except InvalidOperation:
        raise ValueError(f"not a valid amount: {text!r}")
    if not d.is_finite() or d <= 0:
        raise ValueError("amount must be positive")
    paise = d * 100
    if paise != paise.to_integral_value():
        raise ValueError("amount has more than 2 decimal places")
    return int(paise)


def fmt(paise: int) -> str:
    return f"₹{paise // 100:,}.{paise % 100:02d}"


def split_evenly(total: int, people: list[str]) -> dict[str, int]:
    """Split paise so shares always sum to total. Remainder paise go one each to the
    first people in sorted-name order, so the result is deterministic."""
    if not people:
        raise ValueError("split_among must not be empty")
    ordered = sorted(set(people))
    base, extra = divmod(total, len(ordered))
    return {p: base + (1 if i < extra else 0) for i, p in enumerate(ordered)}
