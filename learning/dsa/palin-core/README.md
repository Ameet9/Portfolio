# PalinCore — Longest Palindromic Subsequence (interval DP)

`lps(i, j)`: if `s[i] == s[j]` the matching ends wrap the best inner palindrome (`2 + lps(i+1, j-1)`); otherwise one end is not in the answer (`max(lps(i+1, j), lps(i, j-1))`). Implemented as plain recursion (counts calls), memoised recursion (counts calls and distinct states), bottom-up tabulation by increasing substring length, an O(n)-space length-only version, **reconstruction** of an actual subsequence by walking back through the table, and the follow-up `min_insertions_to_palindrome = len(s) - LPS`, plus a function that really *builds* a palindrome with that many insertions.

## Verified
`python -m pytest -q -s` — 25 tests: known values for all four implementations, the subsequence-vs-substring distinction ("abcxdcba" -> 7), 300 random strings against an independent exhaustive oracle (every subsequence, longest first), 400 reconstructions each checked to be a palindrome, a subsequence of the input and of the right length, every table cell equal to the oracle on that substring, minimum-insertions known values, 400 constructed palindromes containing `s` with exactly the predicted number of insertions, and a brute-force proof over all binary strings up to length 6 that no shorter palindrome contains `s`.
Measured overlap (20 distinct letters): plain recursion 1 048 575 calls; memoised 381 calls and 190 distinct states.
Benchmark (single run, distinct letters): n=10 0.27 ms / 0.05 ms / 0.03 ms (brute / memo / table); n=15 8.1 / 0.11 / 0.05; n=20 311 / 0.24 / 0.09; n=24 **4 538 ms** / 0.27 / 0.10 — brute force roughly doubles with each extra character.
Mutation check: 25 mutants, 22 caught. The 3 survivors are equivalent or were a missing test: two drop the `length > 2` / `j-1 >= i+1` guard, which only reads below-diagonal cells that are always 0, and one (`lps_memo("")`) was a real gap I closed with a test.

## NOT verified
- Reconstruction returns *one* optimal answer; several exist and ties are broken towards dropping the left end, so do not expect a specific string.
- The memoised version recurses up to depth n, so it is only for short inputs (the tabulated version was run on 1 000 characters).
- Timings are single runs on one machine.
