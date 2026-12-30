# MedianMerge: the median of two sorted arrays without merging them

Finds the median across two sorted arrays (think: two servers' sorted latency logs) by binary-searching a **partition**, in O(log min(m, n)), without building the merged list. A generalisation, `kth_smallest`, is included.

```bash
python bench.py                          # merge-and-scan vs partition search
python mergemedian_cli.py a.txt b.txt    # one number per line, each file sorted
python -m pytest -q                      # 11 tests
```

## Idea (`medianmerge.py`)
The median splits the combined data into a left half and a right half of equal size (the left half is one larger when the total is odd). Take `i` elements of A into the left half, so B must give `j = (m + n + 1) // 2 - i`. The cut is valid when `A[i-1] <= B[j]` and `B[j-1] <= A[i]`.
- **Sentinels:** `-inf` before the start and `+inf` after the end make cuts at the edges always valid on that side, so empty arrays need no special cases.
- **Search the smaller array:** that keeps `j` in range and gives log(min(m, n)).
- If `A[i-1] > B[j]`, too many were taken from A, so move left. Otherwise move right.
- The median is `max(left)` for an odd total, and `(max(left) + min(right)) / 2` for an even total.
- You search for a *split point*, not a value, because the two arrays constrain each other through `j = half - i`, and values alone can't express that.

## Measured (pure Python, one laptop)
| m = n | merge and scan | partition (`validate=False`) | default (validated) |
|---|---|---|---|
| 1,000 | 1.5 ms | 28 µs | 1.7 ms |
| 100,000 | 124 ms | 13 µs | 212 ms |
| 2,000,000 | 2.9 s | 21 µs | **3.9 s** |

Two findings:
- The partition search itself is microseconds and barely grows. A read-counting test shows 1000x more data needs under 3x the reads.
- **The default is slower than merging**, because it first verifies that both inputs are sorted and numeric, an O(m+n) scan. My first version silently did this and the read-counting test caught it. Pass `validate=False` when the caller already guarantees sorted input, which is the normal case for log files you wrote sorted.

## Tests
- Hand cases, empty inputs on either side, and tiny arrays against huge ones.
- Non-overlapping arrays in both argument orders, and argument-order symmetry.
- 5,000 random pairs (heavy duplicates and almost none) against brute force and `statistics.median`.
- Floats, `kth_smallest` for every k, and the read-count scaling.
- Validation of unsorted, NaN, string and bool input.
- Mutation check: moving the search the wrong way fails the tests.

## Interview answers
- **Why log(min(m, n)):** only the smaller array's cut index is searched, and the other cut is derived from it.
- **Generalises to** the k-th smallest of two sorted arrays. The median is k = (m+n+1)/2, and `kth_smallest` discards k/2 elements per step.
- **When merging is better:** small inputs, arrays that will be merged anyway, or when simplicity matters more than a log factor.

## Limits
- Needs random access (a list or array). Two files on disk would need an index or a streaming approach.
- The CLI loads both files into memory. A truly out-of-memory version needs seek-able files and the same partition search over file offsets.
- Medians of float data follow float arithmetic, so averaging two large floats can round.
