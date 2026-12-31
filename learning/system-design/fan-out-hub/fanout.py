"""FanOutHub: a Backend-for-Frontend that calls N downstream services concurrently with a PER-CALL timeout and partial-failure
handling, plus a bulkhead (semaphore per dependency).

Result shape per section:  {"data": ..., "degraded": False}  or  {"data": None, "degraded": True, "reason": "timeout|error:...|bulkhead"}
"""
from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Mapping

Call = Callable[[str], Awaitable[Any]]


@dataclass
class Dependency:
    name: str
    call: Call
    timeout: float = 1.0
    max_concurrent: int = 50                   # bulkhead: at most this many in-flight calls to THIS dependency
    queue_wait: float = 0.0                    # how long a request may wait for a bulkhead slot before being shed
    _sem: asyncio.Semaphore = field(init=False, repr=False)

    def __post_init__(self) -> None:
        if self.timeout <= 0 or self.max_concurrent < 1 or self.queue_wait < 0:
            raise ValueError("timeout > 0, max_concurrent >= 1, queue_wait >= 0 required")
        self._sem = asyncio.Semaphore(self.max_concurrent)


async def _acquire(dep: Dependency) -> bool:
    """Bulkhead entry. queue_wait == 0 -> shed immediately when full; otherwise wait up to queue_wait seconds for a slot."""
    if dep.queue_wait == 0:
        if dep._sem.locked():
            return False
        await dep._sem.acquire()                    # slot is free, so this does not suspend: no race with the check above
        return True
    try:
        await asyncio.wait_for(dep._sem.acquire(), timeout=dep.queue_wait)
        return True
    except asyncio.TimeoutError:
        return False


async def _one(dep: Dependency, user_id: str) -> dict[str, Any]:
    if not await _acquire(dep):
        return {"data": None, "degraded": True, "reason": "bulkhead"}
    try:
        data = await asyncio.wait_for(dep.call(user_id), timeout=dep.timeout)       # per-call timeout, not one for the whole gather
        return {"data": data, "degraded": False}
    except asyncio.TimeoutError:
        return {"data": None, "degraded": True, "reason": "timeout"}
    except Exception as exc:                                                         # noqa: BLE001 - one bad dependency must not sink the page
        return {"data": None, "degraded": True, "reason": f"error:{type(exc).__name__}"}
    finally:
        dep._sem.release()


async def aggregate(deps: Mapping[str, Dependency], user_id: str, concurrent: bool = True) -> dict[str, Any]:
    names = list(deps)
    t0 = time.perf_counter()
    if concurrent:
        results = await asyncio.gather(*(_one(deps[n], user_id) for n in names))      # _one never raises, so no return_exceptions needed
    else:
        results = [await _one(deps[n], user_id) for n in names]
    sections = dict(zip(names, results))
    return {
        "user_id": user_id,
        "sections": sections,
        "degraded": any(s["degraded"] for s in results),
        "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
    }
