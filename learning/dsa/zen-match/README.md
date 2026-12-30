# ZenMatch: multi-pattern search with the Z-algorithm

Implements the **Z-function** from scratch (for every position, the length of the longest substring starting there that matches a prefix of the string), uses it to find every occurrence of a pattern in a text, and then measures it honestly against `str.find` and Aho-Corasick on a synthetic log.

```bash
python bench.py           # Z scaling + log search comparison
python -m pytest -q       # 10 tests
```

## Idea (`zenmatch.py`)
- **Z-box:** keep `[l, r)`, the rightmost match against the prefix. For a new position `i` inside it, `z[i]` starts at `min(r - i, z[i - l])`, because the text there is a copy of an earlier part of the string whose answer is already known. Character comparisons only extend past `r`, so total work is O(n).
- **Search:** run Z on `pattern + SEP + text`. Any text position with `Z >= len(pattern)` is a match (overlapping matches included).
- **The separator is a sentinel object**, not a character. A `#` could appear in the input and corrupt the result; a test searches for `a#b` and `a\x00` to prove it does not.

## Finding: the "one run for all patterns" idea does not work
Putting all patterns in front of the text and running Z once only measures matches against the **prefix of the whole string, i.e. the first pattern**. A test shows it silently finds `ERROR` and never looks for `WARN`. The correct single-pass algorithm is **Aho-Corasick** (trie plus failure links), included here and checked against the other two.

## Measured (pure Python, one laptop)
`z_function('a' * n)`, the worst case for naive comparison: 0.056 s, 0.123 s, 0.237 s for n = 100k, 200k, 400k. Doubling n roughly doubles the time, which is linear.

Search for 20 patterns in a synthetic log (all three methods return identical matches):

| log | `str.find` loop | Z per pattern | Aho-Corasick |
|---|---|---|---|
| 5,000 lines (0.3 MB) | 5.8 ms | 3,215 ms (550x slower) | 104 ms (18x slower) |
| 50,000 lines (3.5 MB) | 59.6 ms | 32,362 ms (543x slower) | 1,044 ms (18x slower) |

**The built-in wins by a wide margin.** `str.find` is C code; both algorithms here run as interpreted Python, so they lose by constant factors even though all three scale linearly (the ratios stay flat as the log grows ten times). Z also pays to copy the text into a list per pattern. The honest conclusion: do not hand-roll these in Python for speed. They matter when you need the Z-array itself, when writing in a compiled language, or in an interview.

## Tests
Known Z arrays (`aaaa`, `aabxaab`, empty, single), **2,000 random strings against a brute-force Z**, overlapping matches, 1,500 random searches against `str.find`, the separator cases, empty-pattern rejection, `search_many`, **600 random Aho-Corasick runs with nested and overlapping patterns against `str.find`**, and the concatenation failure above. **Mutation check:** removing the clamp to the Z-box (`z[i-l]` instead of `min(r-i, z[i-l])`) fails the tests. Removing the reuse entirely would keep answers correct but make it O(n^2), which the tests do not detect; only the timing above does.

## Interview answers
- **Why O(n)?** Each comparison either moves `r` right (never moves back) or is skipped by reuse, so at most about 2n steps.
- **Z vs KMP:** both are linear. KMP preprocesses only the pattern (prefix function); Z is computed on the combined string and is often easier to explain.
- **Why a separator?** It caps every Z-value at the pattern length so a match cannot straddle the boundary.
- **Many patterns?** Aho-Corasick, not repeated Z. Fuzzy matching is a different problem (edit distance, Bitap).
