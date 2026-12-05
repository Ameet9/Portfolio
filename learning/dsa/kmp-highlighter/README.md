# KMP Substring Highlighter

```bash
python -m pytest -q
python kmp.py -i error server.log     # line, offsets, [highlighted] line
python benchmark.py
```

## Idea

Naive search re-scans after a mismatch (`O(n*m)` on `aaa...b`). KMP precomputes `lps` for the pattern: the longest *proper* prefix that is also a suffix. On a mismatch the pattern pointer falls back to `lps[j-1]` instead of 0, so the text pointer never moves backward: `O(n + m)`.

`lps("ababaca") = [0,0,1,2,3,0,1]`. "Proper" matters: a prefix equal to the whole string would never make progress.

## Notes

- After a full match, `j = lps[j-1]` so overlapping matches (`aa` in `aaaa` -> 3) are found.
- Verified against the naive version on 500 random strings.
- Empty pattern returns no matches (CLI rejects it) rather than matching everywhere.
- Case-insensitive mode lowercases both sides (offsets stay valid for ASCII; some Unicode case folds change length).
- Alternatives: Rabin-Karp (rolling hash, collisions), Z-algorithm. In production use `str.find`/regex.

## Benchmark honesty

In CPython the "naive" version compares with C-level slices, so it hides most of the `O(n*m)` penalty (`str.find` is still ~100x faster than both). The asymptotic gap is real in languages with per-character loops; in Python, prefer `str.find`.
