"""1) The plan's fairness experiment: k=10, 10,000 numbered items, 5,000 runs, how often does each item land in the sample?
   2) A stream too big to store: memory stays O(k).          python bench.py [--quick]"""
import math
import random
import sys
import time
import tracemalloc
from collections import Counter

from reservoir import event_stream, reservoir_sample

N, K, RUNS = 10_000, 10, (500 if "--quick" in sys.argv else 5_000)
t0 = time.perf_counter()
freq = Counter()
for r in range(RUNS):
    freq.update(reservoir_sample(range(N), K, random.Random(r)))
dt = time.perf_counter() - t0

expected = RUNS * K / N                               # each item should appear this often on average
counts = [freq[i] for i in range(N)]
print(f"{RUNS} runs x {N} items, k={K}  ({dt:.1f} s)")
print(f"  expected appearances per item: {expected:.2f}   observed mean: {sum(counts) / N:.2f}   min {min(counts)}  max {max(counts)}")
print("  appearances by decile of the stream (expected {:.0f} each):".format(RUNS * K / 10))
for d in range(10):
    c = sum(counts[d * N // 10:(d + 1) * N // 10])
    print(f"    items {d * N // 10:>5}-{(d + 1) * N // 10 - 1:<5} {c:>6}  {'#' * round(40 * c / (RUNS * K / 10) / 1.0)}")
sd = math.sqrt(RUNS * K / 10)
dev = max(abs(sum(counts[d * N // 10:(d + 1) * N // 10]) - RUNS * K / 10) for d in range(10)) / sd
print(f"  largest decile deviation: {dev:.2f} standard deviations (a fair sampler stays within ~3)")
print(f"  first 10 items vs the rest: {sum(counts[:10]) / 10:.2f} vs {sum(counts[10:]) / (N - 10):.2f} appearances per item (no head start)")

print("\nA stream we never store: 3,000,000 events, keep 1,000")
tracemalloc.start()
t = time.perf_counter()
sample = reservoir_sample(event_stream(3_000_000), 1_000, random.Random(1))
dt = time.perf_counter() - t
_, peak = tracemalloc.get_traced_memory()
print(f"  sampled {len(sample)} events in {dt:.1f} s, peak memory {peak / 1e6:.2f} MB (storing all 3M would need ~{3_000_000 * 400 / 1e6:.0f} MB+)")
print(f"  levels in the sample: {dict(Counter(e['level'] for e in sample))}  (source mix is 4:1:1 INFO:WARN:ERROR)")
