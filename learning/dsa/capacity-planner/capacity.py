"""Minimum ship capacity to deliver packages (in order) within D days: binary search on the answer."""
from __future__ import annotations

import argparse


def _validate(weights: list[int], days: int) -> None:
    if not weights:
        raise ValueError("weights must not be empty")
    if any(w <= 0 for w in weights):
        raise ValueError("weights must be positive")
    if not 1 <= days <= len(weights):
        raise ValueError("days must be between 1 and len(weights)")


def days_needed(weights: list[int], capacity: int) -> int:
    days, load = 1, 0
    for w in weights:
        if load + w > capacity:
            days, load = days + 1, 0
        load += w
    return days


def can_ship(weights: list[int], days: int, capacity: int) -> bool:
    """Monotonic predicate: false ... false true ... true as capacity grows."""
    return capacity >= max(weights) and days_needed(weights, capacity) <= days


def min_capacity(weights: list[int], days: int, trace: list[tuple] | None = None) -> int:
    _validate(weights, days)
    lo, hi = max(weights), sum(weights)
    while lo < hi:
        mid = (lo + hi) // 2
        ok = can_ship(weights, days, mid)
        if trace is not None:
            trace.append((lo, hi, mid, ok, days_needed(weights, mid)))
        if ok:
            hi = mid          # mid might be the answer: keep it
        else:
            lo = mid + 1      # mid is too small: discard it
    return lo


def min_capacity_brute(weights: list[int], days: int) -> int:
    _validate(weights, days)
    cap = max(weights)
    while days_needed(weights, cap) > days:
        cap += 1
    return cap


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--weights", type=int, nargs="+", default=[1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    p.add_argument("--days", type=int, default=5)
    a = p.parse_args()
    trace: list[tuple] = []
    ans = min_capacity(a.weights, a.days, trace)
    print(f"{'lo':>6}{'hi':>6}{'mid':>6}  fits  days")
    for lo, hi, mid, ok, d in trace:
        print(f"{lo:>6}{hi:>6}{mid:>6}  {'yes' if ok else 'no ':4}  {d}")
    print(f"minimum capacity: {ans}")


if __name__ == "__main__":
    main()
