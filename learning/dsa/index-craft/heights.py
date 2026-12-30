"""Height of a B-Tree vs a perfectly balanced binary tree (log2 N). Run: python heights.py"""
import math
import random

from indexcraft import BTree

print(f"{'N':>9} {'log2 N':>7} | " + " ".join(f"t={t:<3}height" for t in (2, 10, 50, 200)))
for n in (1_000, 10_000, 100_000, 1_000_000):
    row = []
    keys = list(range(n))
    random.Random(1).shuffle(keys)
    for t in (2, 10, 50, 200):
        b = BTree(t)
        for k in keys:
            b.insert(k)
        row.append(b.height())
    print(f"{n:>9} {math.log2(n):>7.1f} | " + " ".join(f"{h:>12}" for h in row))
