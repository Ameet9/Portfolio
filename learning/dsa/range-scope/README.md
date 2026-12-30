# RangeScope: O(1) range-minimum queries with a Sparse Table

Answers "what was the minimum in `[l, r]`?" in **constant time** after an O(n log n) build, for data that never changes. A segment tree is included for comparison, because "sparse table or segment tree?" is the real interview question. Pure Python.

```bash
python bench.py           # brute force vs segment tree vs sparse table
python -m pytest -q       # 14 tests
```

## Idea (`rangescope.py`)
- `table[k][i]` = the minimum of the `2^k` elements starting at `i`. Row 0 is the array; each row is built from the one below: `table[k][i] = min(table[k-1][i], table[k-1][i + 2^(k-1)])`. That reuse is why the build is O(n log n), not recomputed per block.
- **Query:** let `k = floor(log2(r - l + 1))` (computed with `bit_length`, so no floating-point log). Then `min(table[k][l], table[k][r - 2^k + 1])`. Two blocks of length `2^k` cover `[l, r]` and may **overlap**.
- **Why overlap is fine:** `min` is idempotent (`min(x, x) = x`), so counting an element twice changes nothing. For **sum** it breaks; a test builds a sum table and shows the wrong answer. Max, gcd, AND and OR work like min.
- Worked example in the tests: for `[5,2,8,6,3,7,1,4]`, `query(2, 6)` has length 5, so `k = 2` and the blocks `[2..5]` and `[3..6]` overlap on `[3..5]`; the answer is 1.

## Measured (pure Python, one laptop, single runs)
100,000 numbers, 10,000 random queries (ranges average about 25,000 long):

| | queries | build | notes |
|---|---|---|---|
| brute force | 9.69 s | none | O(range length) |
| segment tree | 0.055 s | 0.043 s | O(log n) per query **and** per update |
| sparse table | **0.010 s** | 0.173 s | 15.7 cells per element (1.57 M cells) |

- The sparse table is about **955x faster than brute force** and **5.4x faster than the segment tree** on queries. All three returned identical answers on all 10,000 queries.
- **Updates:** a segment tree update takes about 6 microseconds. The sparse table has no update; a full rebuild takes about 187 ms, the cost of roughly **30,000 segment-tree updates**. If more than a few updates happen per rebuild interval, the segment tree wins overall.
- Cost to remember: **memory**, about `n log n` cells.

## Limits (the three-line note the brief asks for)
- A sparse table is for **static** data only. Changing one element invalidates up to `n` cells in every row, so you rebuild. A test updates an array and shows the old table returning wrong answers until it is rebuilt.
- It only answers **idempotent** operations in O(1). Sums and counts need a prefix-sum array (O(1) for static data) or a Fenwick/segment tree (with updates).
- Pick: static data and many queries means sparse table; updates mixed with queries means segment tree or Fenwick tree.

## Tests (14)
The hand-worked table, **every possible range of every array up to length 29 against brute force**, 3,000 random queries on a 5,000-element array, floats/negatives/duplicates, single element and power-of-two lengths, max and the non-idempotent sum, table size, segment tree updates versus the stale sparse table, index lookup, invalid ranges and inputs (NaN, bool, empty, non-integer indices). **Mutation checks, each caught:** `ceil` instead of `floor` for `k`, an off-by-one in the second block, and a wrong half when building. One test expectation of mine was wrong at first (a hand-computed table cell); the code was right, which the brute-force comparisons showed.

## Interview answers
- **Sparse table vs segment tree:** static data with many queries versus data that changes.
- **Complexity:** O(n log n) build and space, O(1) query.
- **Why `floor(log2(len))`?** It is the largest power of two that fits, so two blocks always cover the range.
- **Why not for sums?** Overlap double counts; sums are not idempotent.
