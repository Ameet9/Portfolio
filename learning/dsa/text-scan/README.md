# TextScan — Boyer-Moore (bad-character rule) vs naive search

Right-to-left comparison with a last-occurrence table; on a mismatch the pattern shifts so the offending text character lines up with its last occurrence (at least 1, never backwards; the whole pattern when the character is absent). After a match it shifts by 1 so overlapping matches are found. CLI: `python textscan.py <pattern> <file>` prints `offset<TAB>line:col`.

## Verified
`python -m pytest -q` — 215 tests incl. 200 random inputs against the naive scan, overlapping matches, unicode, the negative-shift trap, a comparison-count test (random 100 000-char text, 10-char pattern: < 1/3 comparison per character), and the quadratic worst case for the bad-character rule alone. `python bench.py` (1.5 M chars): 0.12–0.21 comparisons/char; 70–114 ms vs 178–189 ms for the naive scan. Mutation check: 16 mutants, 15 caught; the survivor (the explicit empty-pattern branch) is equivalent because the general loop already yields every position.

## NOT verified
- Only the bad-character rule: no good-suffix rule, so the worst case is O(n·m); for repetitive patterns the speed-up is small.
- The naive baseline uses C-level string slicing, so the wall-clock comparison is between Python code paths, not a statement about C `grep`.
- Files are read whole into memory (no streaming) and decoded as UTF-8 with replacement.
