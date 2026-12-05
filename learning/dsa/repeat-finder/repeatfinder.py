"""CLI: python repeatfinder.py file.txt   |   python repeatfinder.py --benchmark"""
from __future__ import annotations

import argparse
import random
import string
import sys
import time

from suffix import longest_repeated_substring, suffix_array, suffix_array_naive


def benchmark(sizes=(1_000, 10_000, 100_000), naive_limit=10_000) -> None:
    rng = random.Random(5)
    print(f"{'n':>8}{'naive (ms)':>14}{'doubling (ms)':>16}")
    for n in sizes:
        text = "".join(rng.choices(string.ascii_lowercase, k=n))
        t = time.perf_counter()
        suffix_array(text)
        fast = (time.perf_counter() - t) * 1000
        if n <= naive_limit:  # n suffix slices ~ n^2/2 bytes of memory: skip beyond this
            t = time.perf_counter()
            suffix_array_naive(text)
            naive = f"{(time.perf_counter() - t) * 1000:.1f}"
        else:
            naive = "skipped"
        print(f"{n:>8}{naive:>14}{fast:>16.1f}")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file", nargs="?")
    ap.add_argument("--benchmark", action="store_true")
    args = ap.parse_args(argv)
    if args.benchmark:
        benchmark()
        return 0
    if not args.file:
        ap.error("provide a file or --benchmark")
    with open(args.file, encoding="utf-8", errors="replace") as fh:
        text = fh.read().rstrip("\n")
    sub, positions = longest_repeated_substring(text)
    if not sub:
        print("no repeated substring")
        return 0
    print(f"longest repeated substring ({len(sub)} chars): {sub!r}")
    print("occurs at:", ", ".join(map(str, positions)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
