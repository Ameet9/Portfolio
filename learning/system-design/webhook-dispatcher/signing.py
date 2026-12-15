"""HMAC-SHA256 request signing. Signs `timestamp.body` so a captured request can't be replayed later."""
from __future__ import annotations

import hashlib
import hmac
import time

MAX_SKEW_S = 300


def sign(secret: bytes, body: bytes, timestamp: int) -> str:
    return hmac.new(secret, f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()


def verify(secret: bytes, body: bytes, timestamp: str, signature: str, now: float | None = None) -> bool:
    """Constant-time compare on the RAW bytes received (never re-serialised JSON)."""
    try:
        ts = int(timestamp)
    except (TypeError, ValueError):
        return False
    if abs((now if now is not None else time.time()) - ts) > MAX_SKEW_S:
        return False
    return hmac.compare_digest(sign(secret, body, ts), signature or "")
