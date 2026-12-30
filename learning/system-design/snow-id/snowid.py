"""SnowID: Snowflake-style 64-bit ids. | 0 (sign) | 41 bits ms since custom epoch | 10 bits worker | 12 bits sequence |

* time-ordered (index friendly, unlike UUIDv4), unique across workers without any coordination at generation time;
* 4096 ids / ms / worker = 4,096,000 per second per worker; 1024 workers; 41 bits of ms = ~69.7 years from the epoch;
* the hard parts are worker-id assignment (see README) and a clock that moves backwards.
"""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from typing import Callable

TIMESTAMP_BITS, WORKER_BITS, SEQUENCE_BITS = 41, 10, 12
MAX_WORKER = (1 << WORKER_BITS) - 1
MAX_SEQUENCE = (1 << SEQUENCE_BITS) - 1
MAX_TIMESTAMP = (1 << TIMESTAMP_BITS) - 1
WORKER_SHIFT = SEQUENCE_BITS
TIMESTAMP_SHIFT = SEQUENCE_BITS + WORKER_BITS
DEFAULT_EPOCH_MS = 1_735_689_600_000          # 2025-01-01T00:00:00Z


class ClockMovedBackwards(Exception):
    pass


class EpochExhausted(Exception):
    pass


@dataclass(frozen=True)
class Decoded:
    timestamp_ms: int      # absolute unix ms
    worker_id: int
    sequence: int


def now_ms() -> int:
    return time.time_ns() // 1_000_000


class SnowflakeGenerator:
    def __init__(self, worker_id: int, epoch_ms: int = DEFAULT_EPOCH_MS, clock: Callable[[], int] = now_ms,
                 sleep: Callable[[float], None] = time.sleep, max_backward_wait_ms: int = 5):
        if not isinstance(worker_id, int) or isinstance(worker_id, bool) or not 0 <= worker_id <= MAX_WORKER:
            raise ValueError(f"worker_id must be an integer in 0..{MAX_WORKER}")
        if clock() < epoch_ms:
            raise ValueError("epoch is in the future")
        self.worker_id, self.epoch_ms, self.clock, self.sleep = worker_id, epoch_ms, clock, sleep
        self.max_backward_wait_ms = max_backward_wait_ms
        self._last = -1
        self._seq = 0
        self._lock = threading.Lock()
        self.waits = 0                           # instrumentation: sequence overflows / backward waits

    def next_id(self) -> int:
        with self._lock:
            ts = self.clock()
            if ts < self._last:
                behind = self._last - ts
                if behind > self.max_backward_wait_ms:
                    raise ClockMovedBackwards(f"clock is {behind} ms behind the last id; refusing to risk duplicates")
                self.waits += 1
                self.sleep(behind / 1000)                       # small NTP step: wait it out
                ts = self.clock()
                if ts < self._last:
                    raise ClockMovedBackwards("clock still behind after waiting")
            if ts == self._last:
                self._seq = (self._seq + 1) & MAX_SEQUENCE
                if self._seq == 0:                              # 4096 ids this millisecond: wait for the next one
                    self.waits += 1
                    while ts <= self._last:
                        ts = self.clock()
                        if ts <= self._last:
                            self.sleep(0.0001)
            else:
                self._seq = 0
            self._last = ts
            rel = ts - self.epoch_ms
            if rel > MAX_TIMESTAMP:
                raise EpochExhausted("41-bit timestamp exhausted; choose a newer epoch")
            return (rel << TIMESTAMP_SHIFT) | (self.worker_id << WORKER_SHIFT) | self._seq

    def decode(self, id_: int) -> Decoded:
        return decode(id_, self.epoch_ms)


def decode(id_: int, epoch_ms: int = DEFAULT_EPOCH_MS) -> Decoded:
    if not isinstance(id_, int) or isinstance(id_, bool) or not 0 <= id_ < (1 << 63):
        raise ValueError("not a valid 63-bit non-negative id")
    return Decoded((id_ >> TIMESTAMP_SHIFT) + epoch_ms, (id_ >> WORKER_SHIFT) & MAX_WORKER, id_ & MAX_SEQUENCE)


def capacity() -> dict:
    return {
        "ids_per_ms_per_worker": MAX_SEQUENCE + 1,
        "ids_per_second_per_worker": (MAX_SEQUENCE + 1) * 1000,
        "workers": MAX_WORKER + 1,
        "ids_per_second_system": (MAX_SEQUENCE + 1) * 1000 * (MAX_WORKER + 1),
        "years_until_exhausted": MAX_TIMESTAMP / (1000 * 3600 * 24 * 365.25),
        "total_bits": 1 + TIMESTAMP_BITS + WORKER_BITS + SEQUENCE_BITS,
    }
