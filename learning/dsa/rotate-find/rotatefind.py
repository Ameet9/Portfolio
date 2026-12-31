"""Binary search in a rotated sorted array (with and without duplicates) + a circular-log timestamp finder."""
from __future__ import annotations

from collections.abc import Sequence


def linear_search(a: Sequence[int], target: int) -> int:
    """Oracle: first index of target, or -1."""
    for i, x in enumerate(a):
        if x == target:
            return i
    return -1


def find_min(a: Sequence[int]) -> int:
    """Index of the minimum in a rotated sorted array WITHOUT duplicates."""
    if not a:
        raise ValueError("empty array")
    lo, hi = 0, len(a) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] > a[hi]:
            lo = mid + 1  # the drop is to the right of mid
        else:
            hi = mid      # mid itself may be the minimum
    return lo


def search(a: Sequence[int], target: int) -> int:
    """Index of target in a rotated sorted array WITHOUT duplicates, or -1. O(log n)."""
    lo, hi = 0, len(a) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if a[mid] == target:
            return mid
        if a[lo] <= a[mid]:  # left half is sorted
            if a[lo] <= target < a[mid]:
                hi = mid - 1
            else:
                lo = mid + 1
        else:  # right half is sorted
            if a[mid] < target <= a[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return -1


def contains(a: Sequence[int], target: int) -> bool:
    """Membership in a rotated sorted array WITH duplicates. Worst case O(n) (e.g. all equal but one)."""
    lo, hi = 0, len(a) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if a[mid] == target:
            return True
        if a[lo] == a[mid] == a[hi]:
            lo += 1  # cannot tell which half is sorted: shrink both ends
            hi -= 1
        elif a[lo] <= a[mid]:
            if a[lo] <= target < a[mid]:
                hi = mid - 1
            else:
                lo = mid + 1
        else:
            if a[mid] < target <= a[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return False


def find_min_with_duplicates(a: Sequence[int]) -> int:
    """Minimum VALUE of a rotated sorted array with duplicates."""
    if not a:
        raise ValueError("empty array")
    lo, hi = 0, len(a) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] > a[hi]:
            lo = mid + 1
        elif a[mid] < a[hi]:
            hi = mid
        else:
            hi -= 1  # a[mid] == a[hi]: the minimum may be on either side, so drop one duplicate
    return a[lo]


class _Keys:
    """Read-only view of the timestamps of a buffer, without copying it."""

    def __init__(self, buf: list[tuple[int, str]]) -> None:
        self.buf = buf

    def __len__(self) -> int:
        return len(self.buf)

    def __getitem__(self, i: int) -> int:
        return self.buf[i][0]


class CircularLogFinder:
    """A fixed-size ring buffer of (timestamp, line) in write order. Once full, the oldest entries are overwritten,
    so the underlying list is a rotated array sorted by timestamp. Timestamps must be non-decreasing as written
    and are assumed unique for `find`."""

    def __init__(self, capacity: int) -> None:
        if capacity < 1:
            raise ValueError("capacity must be >= 1")
        self.capacity = capacity
        self.buf: list[tuple[int, str]] = []
        self.head = 0  # next slot to overwrite once full

    def append(self, ts: int, line: str) -> None:
        last = self.newest_ts()
        if last is not None and ts < last:
            raise ValueError("timestamps must be non-decreasing")
        if len(self.buf) < self.capacity:
            self.buf.append((ts, line))
        else:
            self.buf[self.head] = (ts, line)
            self.head = (self.head + 1) % self.capacity

    def newest_ts(self) -> int | None:
        if not self.buf:
            return None
        return self.buf[(self.head - 1) % len(self.buf)][0]

    def find(self, ts: int) -> int:
        """Physical index of the entry with this timestamp, or -1. O(log n) over the rotated buffer."""
        return search(_Keys(self.buf), ts)  # type: ignore[arg-type]

    def line_at(self, ts: int) -> str | None:
        i = self.find(ts)
        return None if i < 0 else self.buf[i][1]
