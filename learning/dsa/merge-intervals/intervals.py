"""Calendar interval toolkit: merge, conflicts, attendability, minimum rooms.

Intervals are (start, end) minutes from midnight, half-open: [start, end).
Back-to-back meetings (10:00 end, 10:00 start) do NOT conflict.
"""
from __future__ import annotations

import heapq

Interval = tuple[int, int]


def overlaps(a: Interval, b: Interval) -> bool:
    """True if a and b share time. Strict inequalities: touching endpoints don't overlap."""
    return a[0] < b[1] and b[0] < a[1]


def _validated_sorted(intervals: list[Interval]) -> list[Interval]:
    for s, e in intervals:
        if s >= e:
            raise ValueError(f"invalid interval ({s}, {e}): start must be < end")
    return sorted(intervals)


def merge_intervals(intervals: list[Interval]) -> list[Interval]:
    """Merge overlapping intervals. Touching intervals are kept separate."""
    merged: list[Interval] = []
    for s, e in _validated_sorted(intervals):
        if merged and s < merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))
    return merged


def find_conflicts(intervals: list[Interval]) -> list[tuple[Interval, Interval]]:
    """All overlapping pairs (sorted sweep; stops comparing once a start passes the end)."""
    ordered = _validated_sorted(intervals)
    conflicts = []
    for i, a in enumerate(ordered):
        for b in ordered[i + 1:]:
            if b[0] >= a[1]:
                break
            conflicts.append((a, b))
    return conflicts


def can_attend_all(intervals: list[Interval]) -> bool:
    ordered = _validated_sorted(intervals)
    return all(ordered[i][1] <= ordered[i + 1][0] for i in range(len(ordered) - 1))


def min_meeting_rooms(intervals: list[Interval]) -> int:
    """Min-heap of end times = meetings currently in progress; its peak size is the answer."""
    rooms: list[int] = []
    peak = 0
    for s, e in _validated_sorted(intervals):
        while rooms and rooms[0] <= s:   # meeting already ended (<= : touching frees the room)
            heapq.heappop(rooms)
        heapq.heappush(rooms, e)
        peak = max(peak, len(rooms))
    return peak


def min_meeting_rooms_two_pointers(intervals: list[Interval]) -> int:
    """Alternative: walk sorted starts and sorted ends independently."""
    _validated_sorted(intervals)
    starts = sorted(s for s, _ in intervals)
    ends = sorted(e for _, e in intervals)
    j = peak = 0
    for i, s in enumerate(starts):
        if s >= ends[j]:
            j += 1
        peak = max(peak, i - j + 1)
    return peak


def fmt(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def parse(text: str) -> Interval:
    """'09:00-10:30' -> (540, 630)."""
    def hm(t: str) -> int:
        h, m = t.strip().split(":")
        return int(h) * 60 + int(m)
    start, end = text.split("-")
    return hm(start), hm(end)


def report(meetings: list[str]) -> str:
    iv = [parse(m) for m in meetings]
    lines = ["Busy blocks: " + ", ".join(f"{fmt(s)}-{fmt(e)}" for s, e in merge_intervals(iv))]
    conflicts = find_conflicts(iv)
    lines.append("Conflicts: " + ("none" if not conflicts else "; ".join(
        f"{fmt(a[0])}-{fmt(a[1])} x {fmt(b[0])}-{fmt(b[1])}" for a, b in conflicts)))
    lines.append(f"Can attend all: {can_attend_all(iv)}")
    lines.append(f"Min rooms: {min_meeting_rooms(iv)}")
    return "\n".join(lines)


if __name__ == "__main__":
    import sys
    print(report(sys.argv[1:] or ["09:00-10:00", "09:30-11:00", "10:00-10:30", "13:00-14:00", "13:00-13:30"]))
