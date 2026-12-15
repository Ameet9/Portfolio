"""python palindrome_finder.py "racecar is a palindrome" [--trace]

Prints the longest palindromic substring (leftmost on ties) and times all three algorithms.
"""
import argparse
import sys
import time

from palindromes import ALGORITHMS, manacher

MAX_BRUTE = 600           # brute force is O(n^3): skip it for long inputs instead of hanging

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("text", nargs="?", help="text to search (or pipe it on stdin)")
p.add_argument("--trace", action="store_true", help="print Manacher's state at each position (stderr)")
a = p.parse_args()
text = a.text if a.text is not None else sys.stdin.read().rstrip("\n")

results = {}
for name, fn in ALGORITHMS.items():
    if name == "brute" and len(text) > MAX_BRUTE:
        results[name] = None
        continue
    t = time.perf_counter()
    out = fn(text)
    results[name] = (out, time.perf_counter() - t)

answers = {r[0] for r in results.values() if r}
assert len(answers) == 1, f"algorithms disagree: {results}"       # never print an answer the three don't agree on
best = next(iter(answers))
print(f"longest palindromic substring: {best!r} (length {len(best)})")
for name, r in sorted(((n, r) for n, r in results.items() if r), key=lambda x: x[1][1]):
    print(f"  {name:<9} {r[1] * 1e6:12.1f} us")
for name, r in results.items():
    if r is None:
        print(f"  {name:<9} skipped (n={len(text)} > {MAX_BRUTE}, it is O(n^3))")
fastest = min((n for n, r in results.items() if r), key=lambda n: results[n][1])
print(f"fastest here: {fastest}")
if a.trace:
    manacher(text, trace=True)
