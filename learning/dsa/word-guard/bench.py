import random, re, string, time
from wordguard import WordGuard, naive_find_all

rng = random.Random(3)
def word(): return "".join(rng.choice(string.ascii_lowercase) for _ in range(rng.randint(4, 9)))
text = " ".join(word() for _ in range(150_000))                    # ~1.2 MB
print(f"text length: {len(text):,} chars")
print(f"{'patterns':>9} {'build':>8} {'AhoCorasick':>12} {'str.find loop':>14} {'speedup':>8} {'re alternation':>15} same")
for k in (10, 100, 500, 1000, 2000, 5000, 10000):
    pats = [word() for _ in range(k)]
    t = time.perf_counter(); g = WordGuard(pats); tb = time.perf_counter() - t
    t = time.perf_counter(); a = g.find_all(text); ta = time.perf_counter() - t
    t = time.perf_counter(); n = naive_find_all(text, pats); tn = time.perf_counter() - t
    rx = re.compile("|".join(map(re.escape, sorted(set(pats), key=len, reverse=True))), re.I)
    tr = float("nan")
    if k <= 2000:
        t = time.perf_counter(); r = sum(1 for _ in rx.finditer(text)); tr = time.perf_counter() - t
    print(f"{k:>9} {tb*1000:>6.0f}ms {ta:>11.2f}s {tn:>13.2f}s {tn/ta:>7.1f}x {tr:>14.2f}s {a == n}")
