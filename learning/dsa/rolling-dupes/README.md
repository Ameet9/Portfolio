# Rolling Dupes: Rabin-Karp and a duplicate detector

```bash
pytest                          # 16 tests
python bench.py
python cli.py lines notes.txt   # duplicate lines
python cli.py kgrams notes.txt -k 40
python cli.py search notes.txt "needle"
```
(`dsa/kmp-highlighter` is the deterministic single-pattern alternative.)

## The idea (`rolling.py`)
`hash(s) = sum(ord(s[i]) * BASE^(m-1-i)) mod PRIME` (BASE 256, PRIME 1,000,000,007). Sliding the window one character is O(1):
`new = ((old - ord(dropped) * BASE^(m-1)) * BASE + ord(added)) mod PRIME`, with `BASE^(m-1) mod PRIME` computed once. A test traces `abc -> bcd` by hand and checks the rolled hash equals a from-scratch hash at **every** window of random Unicode text, for several window sizes.

A hash match is only a *candidate*; each reported match, duplicate line or k-gram is confirmed by comparing the real strings. Parameters are injectable, so tests use `PRIME = 7` or `11` to force collisions everywhere and check results still equal the naive oracle (and that `Stats.collisions` shows the verification doing work).

Functions: `search` (all overlapping matches), `search_many` (many equal-length patterns, one pass), `duplicate_lines`, `duplicate_kgrams`.

## Benchmark (one run; pure Python)
| case | Rabin-Karp | naive slice compare | naive char-by-char | `str.find` loop (C) |
|---|---|---|---|---|
| 500k random chars, 40-char pattern | 376 ms | 68 ms | 92 ms | 0.4 ms |
| adversarial: 100k `a`, pattern `a*300 + b` | 86 ms | 22 ms | **4,504 ms** | n/a |
| 8 patterns of length 8 over 500k chars | 384 ms (one pass) | 1,285 ms (8 scans) | | |
| `duplicate_lines`, 100k lines (625 groups) | 208 ms | | | dict of lines: 11 ms |

What this shows, honestly:
- The O(n*m) blow-up is real for the textbook char-by-char loop (4.5 s vs 86 ms) and Rabin-Karp's cost does not depend on the pattern length.
- **In Python it does not beat the built-ins.** Slice comparison and `str.find` run in C, so a pure-Python rolling hash loses to them on single-pattern search, and a plain `dict` beats hashing lines by hand. Rabin-Karp earns its place when you need many patterns in one pass (2.6-3x faster than repeated scans here) or fingerprints you control (dedup, rolling windows over streams, near-duplicate shingling).

## Complexity and collisions
Average O(n + m); worst case O(n*m) if many windows collide (adversarial input against a known base/prime, or a tiny modulus). Mitigations: a larger prime, a random base chosen at startup, or two independent (base, prime) pairs, which is the same probability game as a Bloom filter's false-positive rate. KMP is O(n + m) deterministically with no collision risk, but handles one pattern at a time.

## Limits
`search_many` needs equal-length patterns (group by length otherwise); k-gram detection reports overlapping repeats as-is (no maximal-repeat merging); not a near-duplicate detector (that is MinHash/LSH over shingle sets); the CLI reads at most 50 MiB.
