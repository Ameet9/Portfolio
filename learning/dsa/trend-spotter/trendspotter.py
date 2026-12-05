"""Trending hashtag detector.

    python trendspotter.py mentions.txt            # >n/3 mode (default)
    python trendspotter.py mentions.txt --mode half
    python trendspotter.py --generate 100000       # synthetic stream
"""
from __future__ import annotations

import argparse
import random
import sys
import time

from boyer_moore import elements_over_n_k, frequency_map_baseline, majority_element


def read_mentions(path: str) -> list[str]:
    with open(path, encoding="utf-8") as fh:
        return [tok.lower() for line in fh for tok in line.split() if tok.startswith("#")]


def generate(n: int, seed: int = 7) -> list[str]:
    rng = random.Random(seed)
    tags = [f"#tag{i}" for i in range(2000)]
    # Two heavy hitters (35% each, above the n/3 threshold) hidden in a long tail.
    return rng.choices(["#python", "#cloud"] + tags, weights=[700, 700] + [0.3] * 2000, k=n)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file", nargs="?")
    ap.add_argument("--mode", choices=["half", "third"], default="third")
    ap.add_argument("--generate", type=int, metavar="N")
    args = ap.parse_args(argv)

    if args.generate:
        mentions = generate(args.generate)
    elif args.file:
        mentions = read_mentions(args.file)
    else:
        ap.error("provide a file or --generate N")

    start = time.perf_counter()
    if args.mode == "half":
        winner = majority_element(mentions)
        trending = [winner] if winner is not None else []
    else:
        trending = elements_over_n_k(mentions, 3)
    bm = time.perf_counter() - start

    start = time.perf_counter()
    frequency_map_baseline(mentions, 2 if args.mode == "half" else 3)
    base = time.perf_counter() - start

    print(f"{len(mentions)} mentions, mode={args.mode}")
    print("trending:", ", ".join(sorted(trending)) or "(none)")
    print(f"boyer-moore {bm*1000:.1f} ms (O(1) space) | hashmap {base*1000:.1f} ms (O(n) space)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
