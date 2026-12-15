# StreamSampler: reservoir sampling

A fair random sample of `k` items from a stream of unknown (even endless) length, in one pass, using O(k) memory.

```bash
python -m pytest -q      # 18 tests, ~4 s
python bench.py          # the plan's experiment: 5,000 runs over 10,000 items (~25 s); --quick for 500 runs
```

## Why the obvious approach fails, and why Algorithm R works
The "pick k random indices out of n" baseline (`naive_sample`) needs `n` and the whole list in memory. A live stream has neither.

**Algorithm R** (`Reservoir`): keep the first k items. For item number i > k, draw `j` uniformly from `[0, i)`; if `j < k`, the new item replaces slot `j`.
- **k = 1, by hand:** item 1 starts as the pick. Item 2 replaces it with probability 1/2, item 3 with 1/3. P(item 1 survives) = 1 x 1/2 x 2/3 = **1/3**, and by symmetry so does every item. In general P(item j is the final pick) = 1/j x (j/(j+1)) x ... x ((n-1)/n) = 1/n.
- **General k:** an item that is in the reservoir after i-1 items (probability k/(i-1)) survives item i with probability 1 - (k/i)(1/k) = (i-1)/i, so it is still in with probability k/(i-1) x (i-1)/i = k/i. The newcomer gets in with probability k/i. Induction gives k/n for everyone.
- **Why `j < k` and not "j equals something specific":** `j` is uniform over all i positions seen so far; the chance it lands in the first k is exactly k/i (the newcomer's required inclusion probability), and *given* it landed there, which slot it is is uniform over the k, so every current member is equally likely to be evicted.

## Verified
- **Proof by exhaustion, no randomness:** for (n,k) in (3,1) (5,2) (6,3) (7,3) (4,4) the test enumerates **every** equally likely path of random choices (e.g. 120 paths for n=6, k=3) and checks each item survives in exactly k/n of them, using exact fractions. The k=1, n=3 trace from the brief is checked as 2 of 6 paths each.
- **The brief's empirical check** (`bench.py`: k=10, 10,000 items, 5,000 runs):
  ```
  expected appearances per item: 5.00   observed mean: 5.00
  deciles of the stream: 4973 4960 5046 5056 5108 4879 4993 4921 5024 5040   (expected 5000 each)
  largest decile deviation: 1.71 standard deviations
  first 10 items vs the rest: 5.20 vs 5.00 appearances per item (no head start)
  ```
- **The check has teeth:** a common wrong variant (replace a random slot with a fixed probability 1/2 instead of k/i) fails the same statistical test by more than 20 standard deviations and over-represents the end of the stream more than 5x.
- Stream behaviour: works on a generator that can't be indexed; reservoir never exceeds k items; k > n returns everything; empty stream returns `[]`; `None` is a legal item; k must be a positive integer; same seed gives the same sample.
- **Memory:** 3,000,000 events through a 1,000-item reservoir: peak traced memory **0.28 MB**, versus roughly a gigabyte to store them (my rough estimate, not measured). It took 15 s, because the stream is a pure-Python generator; that cost is the generator, not the sampler.
- The sample's level mix tracked the source (`INFO 669 / WARN 154 / ERROR 177`, source ratio 4:1:1).

## Stretch: weighted sampling (A-Res, Efraimidis-Spirakis)
Each item gets key `u^(1/w)` (computed as `log(u)/w`, which has the same ordering but doesn't underflow for tiny weights); keep the k largest keys in a min-heap of size k. Verified against exact probabilities:
- k = 1 with weights 1,2,3,4: selection frequencies match w/sum(w) to within 5 standard deviations over 30,000 runs.
- k = 2: every one of the 6 pair frequencies matches the exact successive-sampling formula over 40,000 runs, i.e. "draw one proportional to weight, remove it, draw again".
- Equal weights reduce to the uniform sample. Weighting ERROR events 10x in a log stream (about 17% of events) makes them most of a 200-event sample.
- Weights must be finite and > 0 or it raises.

## Interview notes
- **Time/space:** O(n) time (one look at each item), O(k) space, which is the point when n is unbounded.
- **Newer items favoured?** Use time-decayed keys (weight grows with arrival time) or an exponentially weighted variant of A-Res; or sample per time window.
- **Real uses:** log and trace sampling, A/B cohort selection, sampling rows from tables too big to scan twice.
- **Distributed streams:** sample each shard with its own reservoir plus the count it saw, then merge by drawing from the shard reservoirs proportionally to their counts.

## Limits
`random.Random` is not cryptographic. The sample is a list in reservoir order, not arrival order (A-Res returns arrival order). Not thread-safe; one reservoir per consumer. Items are kept by reference.
