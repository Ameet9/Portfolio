import collections, random, sys, time, tracemalloc
from trendtrack import CountMinSketch, TopK

def zipf(rng, n_events, n_items, s):
    w = [1 / (i + 1) ** s for i in range(n_items)]
    return rng.choices(range(n_items), weights=w, k=n_events)

def top10_report(name, cms, truth):
    top = truth.most_common(10)
    errs = [(cms.estimate(k) - v) / v for k, v in top]
    print(f"  {name:<22} top-10 relative error: max {max(errs):.2%}, mean {sum(errs)/len(errs):.2%}")

rng = random.Random(7)
print("A. the plan's scenario: 100,000 hits over 50 endpoints, Zipf s=1.2")
stream = [f"/api/ep{i}" for i in zipf(rng, 100_000, 50, 1.2)]
truth = collections.Counter(stream)
for w, d in [(20, 4), (200, 4)]:
    cms = CountMinSketch(w, d)
    for x in stream: cms.add(x)
    top10_report(f"width={w} depth={d}", cms, truth)
    rare = [k for k, _ in truth.most_common()[-10:]]
    print(f"  {'':<22} 10 rarest: mean relative error {sum((cms.estimate(k)-truth[k])/truth[k] for k in rare)/10:.0%}")
print("  (with only 50 distinct keys a dict is tiny; the sketch only wins when distinct keys are many)")

print("\nB. where it matters: 1,000,000 events over 300,000 distinct keys, Zipf s=1.1")
N, U = 1_000_000, 300_000
stream = [f"/u/{i}" for i in zipf(rng, N, U, 1.1)]
tracemalloc.start()
t = time.perf_counter(); truth = collections.Counter(stream); t_dict = time.perf_counter() - t
dict_mem = tracemalloc.get_traced_memory()[0]; tracemalloc.stop()
print(f"  exact Counter: {len(truth):,} distinct keys, {t_dict:.2f}s, about {dict_mem/1e6:.0f} MB (keys + counts, excluding the stream itself)")
for eps, delta, cons in [(0.001, 0.01, False), (0.001, 0.01, True), (0.0002, 0.01, True)]:
    cms = CountMinSketch.from_error(eps, delta, conservative=cons)
    t = time.perf_counter()
    for x in stream: cms.add(x)
    dt = time.perf_counter() - t
    label = f"eps={eps} {'conservative' if cons else 'standard'}"
    print(f"  {label:<30} {cms.width}x{cms.depth}  {cms.memory_bytes()/1e6:6.2f} MB  {dt:5.2f}s")
    top10_report("", cms, truth)
    bound = eps * N
    viol = sum(cms.estimate(k) - v > bound for k, v in list(truth.items())[:20000])
    print(f"  {'':<22} error > eps*N ({bound:.0f}) for {viol/20000:.2%} of 20,000 sampled keys (delta = {delta:.0%})")

print("\nC. TopK on the same stream (k=10, eps=0.001, conservative)")
tk = TopK(10, CountMinSketch.from_error(0.001, 0.01, conservative=True))
t = time.perf_counter()
for x in stream: tk.add(x)
print(f"  {time.perf_counter()-t:.2f}s for 1,000,000 events; overlap with the true top 10: "
      f"{len({k for k,_ in tk.top()} & {k for k,_ in truth.most_common(10)})}/10")
