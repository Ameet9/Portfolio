# RepeatFinder: Suffix Array + LCP from scratch

```bash
python repeatfinder.py file.txt     # longest repeated substring + every position
python repeatfinder.py --benchmark
pytest
```

1. `suffix_array_naive`: sort all suffixes, O(n^2 log n). Kept as a correctness oracle; tests compare against it on random strings.
2. `suffix_array`: prefix doubling, O(n log^2 n). Ranking by `(rank[i], rank[i+k])` compares 2k characters from earlier work only.
3. `lcp_array`: Kasai, O(n). Walks suffixes in text order; the LCP can drop by at most 1 between consecutive suffixes, so the inner `while` does O(n) total work.
4. `longest_repeated_substring`: the max LCP gives the length; the contiguous block of suffixes with `lcp >= length` gives all positions. Occurrences may overlap (`banana` -> `ana` at 1 and 3).
5. Bonus: `longest_common_substring(a, b)` joins the strings with a separator and keeps only LCPs between suffixes from different halves.

## Benchmark (random lowercase text, CPython)
| n | naive (ms) | prefix doubling (ms) |
|---|---|---|
| 1,000 | 0.8 | 2.7 |
| 10,000 | 73 | 36 |
| 100,000 | skipped | 568 |

Naive wins at n=1,000: it sorts slices with C-level string comparison, while doubling does Python-level work per round. Doubling pulls ahead by 10k and is the only viable option at 100k, where the naive version would need ~5 GB for suffix slices. Numbers vary by machine.

## Notes
- A suffix array uses far less memory than a suffix tree and, with the LCP array, answers most of the same queries.
- Real uses: search indexing, genome alignment, Burrows-Wheeler transform (bzip2).
- Not implemented: O(n log n) radix-sort doubling and SA-IS (O(n)).
