# Quickselect Top-K Finder

Counts words in a file and reports the K most frequent, using three methods that are cross-checked against each other.

```bash
python topk.py somefile.txt -k 10
python topk.py --benchmark
pytest
```

| Method | Time | Notes |
|---|---|---|
| sort + slice | O(n log n) | baseline / oracle |
| heap of size K | O(n log k) | works on a stream, O(k) memory |
| randomized Quickselect (Lomuto) | O(n) average, O(n^2) worst | needs all data in memory |

(n = number of *distinct* words, since counting is done first.)

## Design notes
- **Unique keys.** Ordering is `(-count, word)`. Lomuto degrades to O(n^2) when many keys are equal (very common with counts), so ties are broken by word. This also makes output deterministic.
- **Random pivot** defeats sorted/adversarial input. A test runs on already-sorted and all-equal data.
- Only the K survivors are sorted at the end, never the whole array.
- **Lomuto vs Hoare:** Lomuto is simpler (one index, last-element pivot) but swaps more; Hoare moves two pointers inward, is faster in practice, and is easier to get subtly wrong.
- Median-of-medians gives guaranteed O(n) worst case but is rarely worth its constant factor.

## Benchmark (300k words, ~95k distinct, k=10, best of 3, CPython)
| Method | ms |
|---|---|
| sort + slice | 156 |
| heap (`heapq.nsmallest`) | 20 |
| randomized Quickselect | 76 |

Quickselect is ~2x faster than a full sort, which matches O(n) vs O(n log n). The heap is fastest here because `heapq` is implemented in C while Quickselect is pure Python, and with k=10 the heap does almost no work per item. Heap wins when k is small or the data is a stream; Quickselect wins when k is a large fraction of n and everything is already in memory. Numbers vary by machine; rerun with `python topk.py --benchmark`.
