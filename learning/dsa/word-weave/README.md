# WordWeave — Word Break, brute force → memo → DP → Trie, plus Word Break II

Can `"ilovecodinginpython"` be split into dictionary words? In how many ways? Which ways?

| function | idea | notes |
|---|---|---|
| `can_break_brute` | try every first word, recurse | exponential on `"a"*n + "b"` |
| `can_break_memo` | same recursion, memo keyed by **start index** | key = the only thing that varies between calls |
| `can_break_dp` | `dp[i]` = first i chars breakable, scan back at most `max_word_len` | O(n·L) slices |
| `can_break_trie` | forward DP; one Trie walk per reachable start, stops when no word can continue | no slicing |
| `count_splits` | DP counting (safe on astronomically large counts) | `"a"*60` with `{a,aa}` → 2 504 730 781 961 |
| `all_splits` | predecessor lists + backtracking, `limit` caps output | `limit=None` = unlimited |
| `split_slug` / CLI | `python wordweave.py pythonfastapidev words.txt` | prints segmentations |

Semantics: case-sensitive; empty dictionary entries ignored; empty string is breakable (zero words).

## Measured (this machine, `python bench.py`, worst case `"a"*n+"b"`, words `a..aaaa`)

| n | brute | memo | dp | trie |
|---|---|---|---|---|
| 15 | 21.8 ms | 0.06 ms | 0.01 ms | 0.03 ms |
| 20 | 659 ms | 0.09 ms | 0.02 ms | 0.04 ms |
| 24 | 8497 ms | 0.15 ms | 0.03 ms | 0.06 ms |

Brute force grows ~×13 per +5 characters; the others are flat. At this size the plain `dp` beats the Trie (hash lookups on short slices are cheap); the Trie's advantage is skipping slicing and stopping early when the dictionary has long words — I did not benchmark that case.

## Verification
- 81 pytest tests: classic cases, edge cases, every string up to length 8 over `ab` × 6 dictionaries against the brute-force oracle, 30 random seeds, Word Break II vs an independent enumerator, exponential-output cap, 20 000-character inputs.
- Mutation checks: 10 hand-made mutants (window off-by-one in dp and memo, Trie end flag, Trie early-stop, count, limit, empty word, predecessor lists, dp[j] guard, memo bypass) — all 10 caught.
- Bug found by the tests: my first `can_break_memo` sliced to the end of the string at each index, so the 20k-char test effectively hung; bounding by the longest word fixed it.
- Not verified: Unicode normalisation (é as one vs two code points is treated as different strings).
