import random
import time

from rolling import duplicate_lines, naive_search, search, search_many

rng = random.Random(0)
N = 500_000
text = "".join(rng.choice("abcdefghij ") for _ in range(N))
pat = text[N // 2: N // 2 + 40]


def naive_chars(t, p):
    """The textbook nested loop: compares character by character in Python."""
    m, out = len(p), []
    for i in range(len(t) - m + 1):
        j = 0
        while j < m and t[i + j] == p[j]:
            j += 1
        if j == m:
            out.append(i)
    return out


def timeit(f, *a):
    t = time.perf_counter(); r = f(*a); return time.perf_counter() - t, r


print(f"text {N:,} chars, pattern 40 chars (random text)")
for name, f in (("Rabin-Karp (pure Python)", search), ("naive slice-compare loop", naive_search), ("naive char-by-char loop", naive_chars), ("str.find loop (C)", None)):
    if f is None:
        def find_all(t, p):
            out, i = [], t.find(p)
            while i != -1:
                out.append(i); i = t.find(p, i + 1)
            return out
        f = find_all
    dt, r = timeit(f, text, pat)
    print(f"  {name:<26}{dt*1000:>9.1f} ms  matches={len(r)}")

print("\nadversarial: text = 'a' * 100,000, pattern = 'a' * 300 + 'b' (long partial matches at every position)")
ADV = 100_000
adv_text, adv_pat = "a" * ADV, "a" * 300 + "b"
for name, f in (("Rabin-Karp", search), ("naive slice-compare loop", naive_search), ("naive char-by-char loop", naive_chars)):
    dt, r = timeit(f, adv_text, adv_pat)
    print(f"  {name:<26}{dt*1000:>9.1f} ms  matches={len(r)}")

words = [f"w{i}" for i in range(5)]
lines_ = [" ".join(rng.choice(words) for _ in range(4)) for _ in range(100_000)]
dt, g = timeit(duplicate_lines, lines_)
print(f"\nduplicate_lines over 100,000 lines: {dt*1000:.0f} ms, {len(g)} duplicate groups")
dt2, base = timeit(lambda: {l: i for i, l in enumerate(lines_)})
print(f"  (a plain dict of the lines: {dt2*1000:.0f} ms; Python's built-in hash is C and wins)")

pats = [text[i:i + 8] for i in range(0, 8000, 1000)]
dt, r = timeit(search_many, text, pats)
dt_each, _ = timeit(lambda: [naive_search(text, p) for p in pats])
print(f"\n8 patterns of length 8: one-pass search_many {dt*1000:.0f} ms vs 8 naive scans {dt_each*1000:.0f} ms")
