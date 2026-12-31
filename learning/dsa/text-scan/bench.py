"""Naive vs Boyer-Moore on 2 MB of prose-like text: wall time and character comparisons. Run: python bench.py"""
import random
import time

from textscan import boyer_moore, naive_search

rng = random.Random(7)
words = ["the", "of", "and", "to", "in", "is", "that", "it", "was", "for", "on", "are", "with", "as", "his", "they", "be", "at", "one", "have"]
text = " ".join(rng.choice(words) for _ in range(400_000))
print(f"text: {len(text):,} chars")
for label, pat in (("distinct, rare", "xylophone quartz"), ("distinct, common", "that it was"), ("repetitive", "the the the the")):
    t = time.perf_counter(); a = naive_search(text, pat); tn = time.perf_counter() - t
    st: dict[str, int] = {}
    t = time.perf_counter(); b = boyer_moore(text, pat, st); tb = time.perf_counter() - t
    assert a == b
    print(f"{label:<17} matches={len(a):>5}  naive {tn*1000:7.1f} ms   boyer-moore {tb*1000:7.1f} ms ({st['comparisons']:,} comparisons = {st['comparisons']/len(text):.2f}/char)")
