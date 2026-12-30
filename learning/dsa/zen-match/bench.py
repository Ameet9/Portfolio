import random, time
from zenmatch import AhoCorasick, naive_find_all, search_many, z_function

def timed(fn, reps=3):
    best = 1e9
    for _ in range(reps):
        t = time.perf_counter(); fn(); best = min(best, time.perf_counter() - t)
    return best

# 1) Z-function scaling, worst case for naive comparison: all-equal characters
print("z_function on 'a'*n (best of 3)")
for n in (100_000, 200_000, 400_000):
    print(f"  n={n:>7}: {timed(lambda: z_function('a' * n)):.3f}s")

# 2) multi-pattern log search
rng = random.Random(9)
words = ["GET", "POST", "ok", "user", "id", "cache", "hit", "miss", "db", "query", "slow"]
levels = ["INFO", "INFO", "INFO", "WARN", "ERROR"]
def line(i):
    return f"{i} {rng.choice(levels)} " + " ".join(rng.choice(words) + str(rng.randint(0, 999)) for _ in range(8))
pats = ["ERROR", "WARN", "timeout", "cache miss", "db999", "user42", "slow1", "id7 ", "GET9", "POST1",
        "hit5", "query3", "ok0", "miss8", "refused", "panic", "OOM", "deadlock", "null", "retry"]
for lines in (5_000, 50_000):
    text = "\n".join(line(i) for i in range(lines))
    print(f"\nlog: {lines} lines, {len(text)/1e6:.1f} MB, {len(pats)} patterns")
    t_naive = timed(lambda: {p: naive_find_all(p, text) for p in pats})
    t_z = timed(lambda: search_many(pats, text), reps=1)
    ac = AhoCorasick(pats)
    t_ac = timed(lambda: ac.search(text), reps=1)
    assert search_many(pats, text) == {p: naive_find_all(p, text) for p in pats} == ac.search(text)
    print(f"  str.find loop : {t_naive*1000:9.1f} ms")
    print(f"  Z per pattern : {t_z*1000:9.1f} ms  ({t_z/t_naive:,.0f}x slower)")
    print(f"  Aho-Corasick  : {t_ac*1000:9.1f} ms  ({t_ac/t_naive:,.0f}x slower)")
    print("  all three return identical matches")
