# TrendTrack: Count-Min Sketch frequency estimator

Estimates "how many times have I seen X?" in **fixed memory**, however many distinct items stream past, plus a top-K tracker for "what's trending". It is the frequency counterpart of a Bloom filter (which only answers "seen it?"). Pure Python.

```bash
python bench.py           # plan scenario, then a large-universe comparison with an exact Counter
python -m pytest -q       # 23 tests
```

## Idea (`trendtrack.py`)
- A `depth x width` grid of counters, one hash function per row (derived from one 128-bit digest by double hashing, `h1 + i*h2`).
- `add(x)`: increment `table[row][hash_row(x) % width]` in every row.
- `estimate(x)`: the **minimum** across the rows. A collision can only add other items' counts, never remove any, so each counter is `>= true`, and the minimum is the least-polluted one. That is why the sketch **never underestimates**.
- **Sizing:** `width = ceil(e / eps)`, `depth = ceil(ln(1/delta))` gives `estimate <= true + eps * N` with probability at least `1 - delta`. Width controls the error of one row; depth controls the chance that every row is unlucky at once.
- **Conservative update** (optional): raise only the counters that are below `current minimum + count`. Estimates stay `>=` true but pollution shrinks. It cannot be merged between sketches.
- **Merging:** two sketches with identical width, depth and seed add counter-wise and equal the sketch of both streams (tested), so counting can be sharded.
- **`TopK`:** a candidate dict plus a lazy min-heap of `(estimate, item)`; an item enters when its estimate beats the smallest candidate. O(log k) per event.

## Measured (pure Python, one laptop, single runs)
**A. The brief's scenario: 100,000 hits over 50 endpoints (Zipf s = 1.2)**
| sketch | top-10 relative error | 10 rarest endpoints |
|---|---|---|
| 20 x 4 (deliberately tiny) | max 63%, mean 16% | mean +270% |
| 200 x 4 | 0% | 0% |

With only 50 distinct keys a plain dict is tiny and exact, so this scenario cannot show the memory benefit. It does show the trade-off the brief describes: error is **relatively worst for rare items**, because a rare item's true count is small next to the noise from collisions.

**B. Where it matters: 1,000,000 events, 101,352 distinct keys appeared (Zipf s = 1.1)**
| structure | memory | time | top-10 error |
|---|---|---|---|
| exact `Counter` | about 4 MB (table only; key strings already existed in the stream, so real memory is higher) | 0.24 s | none |
| sketch, eps = 0.001, standard (2719 x 5) | **0.11 MB** | 5.1 s | max 0.92%, mean 0.39% |
| same, conservative update | 0.11 MB | 7.0 s | 0% |
| eps = 0.0002, conservative (13592 x 5) | 0.54 MB | 7.1 s | 0% |

- The sketch used about **36x less memory** than the exact table, and that memory is fixed whatever the number of distinct keys (a test adds 20,000 distinct keys and the size does not change).
- **It is about 20 to 30x slower here**, because `Counter` is C code while my sketch hashes with `blake2b` in interpreted Python. The memory saving is real; the speed result is an artifact of the language and says nothing about a C or Rust implementation.
- Empirical check of the guarantee: for 20,000 sampled keys, **0.00%** had an error above `eps * N` (the promise is at most `delta` = 1%). The bound is conservative.
- Top-K over the full stream: **10/10** of the true top 10 recovered, in 13.5 s.

## Tests (23)
Never underestimates (with deliberately heavy collisions that really happen), exact when there are no collisions, the eps/delta bound on 3,000 keys, sizing formula, conservative update never worse and never below truth, merge equals the sketch of both streams, merge shape/seed/conservative checks, seed determinism, roughly uniform column spread, item type separation (`"1"`, `1`, `b"1"`), bad dimensions and counts, weighted adds, top-K recovery and bounded heap, fixed memory. **Mutation checks, each caught:** `max` instead of `min`, using only the first row, merging sketches with different seeds, and a broken conservative update.

## Limits
- Counters are 64-bit (`array('Q')`), so overflow is not a practical concern, but the structure only supports **adding**: no deletions (a decrement could break the never-underestimates guarantee).
- Hashes are double-hashed from one digest, which is standard and adequate for this structure but weaker than fully independent hash functions.
- Heavy hitters from a sketch can include false positives (an item inflated by collisions); the estimates are upper bounds.
- Not distributed or persistent; no windowing, so "trending now" would need time-decayed or per-window sketches.

## Interview answers
- **Why only overestimates?** Collisions add, never subtract.
- **Why the minimum?** It is the row with the least collision noise.
- **Choosing width and depth:** from the target error `eps` and confidence `delta` (formulas above).
- **Bloom vs Count-Min:** existence with false positives vs frequency as an upper bound; both hash into fixed-size arrays.
- **Trending feature:** sketch plus a small min-heap of top candidates, per time window.
