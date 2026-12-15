# Longest palindromic substring: brute force, expand-around-center, Manacher

```bash
python -m pytest -q                                    # 57 tests
python palindrome_finder.py "racecar is a palindrome"  # answer + timing of all three; --trace shows Manacher's state
python bench.py
```
Tie rule used by all three: the **leftmost** longest palindrome; empty input returns `""`. That is what makes exact cross-checking possible.

## The three algorithms
| | Idea | Time |
|---|---|---|
| `brute_force` | test every substring (skips ones that can't beat the best) | O(n³) |
| `expand_around_center` | 2n-1 centres (n characters for odd lengths, n-1 gaps for even), expand while both ends match | O(n²) |
| `manacher` | same expansion, but reuse what is already known | O(n) |

**Manacher's insight.** Interleave a separator (`a b a` -> `# a # b # a #`) so every palindrome has odd length and there is no odd/even split. Keep the palindrome that reaches furthest right (`center`, `right`). For a new position `i` inside it, its mirror `2*center - i` has a known radius, and a palindrome reflects. So `p[i] = min(right - i, p[mirror])` is guaranteed valid with zero comparisons; only beyond `right` do we have to expand, and each successful expansion pushes `right` forward, which never moves back. `right` advances at most 2n+1 times in total, hence O(n). `--trace` prints the mirror, radius and window at each step.

## Verified
- All three agree **exactly** on every binary string up to length 8 (511 strings) and on 1,500 random strings (alphabet `abc`, length 0-40); the returned string is a real palindrome contained in the input.
- Manacher's radius array equals a by-hand expansion at every centre on 300 random strings.
- Linear work is measured, not assumed: total expansion steps <= 2n+2 on `"a"*50000`, `"ab"*25000` and a random string. `bench.py` shows 1.54 steps/n on random text and 2.00 on all-`a`.
- Unicode and punctuation are plain characters (`été`, `日本日`, `a#b#a`).
- **A bug the tests caught:** my first Manacher used the characters `^` and `$` as border sentinels, so an input like `"^a^"` matched the sentinel and ran off the end (`IndexError`). Sentinels are now unique objects that can never equal an input character. (The `#` separator can't collide, because mirrored positions always have the same parity, so a separator is only ever compared with a separator.)

## Measured (`bench.py`, pure Python, ms)
| n | random: expand | random: Manacher | all-`a`: expand | all-`a`: Manacher |
|---|---|---|---|---|
| 1,000 | 1.2 | 1.5 | 90.3 | 2.3 |
| 10,000 | 9.7 | 14.3 | not run | 21.8 |
| 100,000 | 94.1 | 154.3 | not run | 232 |
| 1,000,000 | not run | 1,846 | not run | 1,883 |

Brute force: 1.0 ms at n=100 on random text; not run beyond 400 (O(n³)). On all-`a` it is oddly fast at n=100 (0.1 ms) because the first substring it tries is the whole string, which my "only try longer ones" pruning then never has to beat. It is not a good case for it, just an easy one.

**What this says, honestly:**
- On ordinary text, **expand-around-center beats Manacher in pure Python** (about 1.5x faster here). Real text has short palindromes, so the quadratic worst case never shows up, and Manacher pays for building the transformed sequence and for more bookkeeping per step.
- Manacher wins where the worst case lives: on `"a"*1000` it is about 40x faster and the gap grows with n (expand-around-center was too slow to run at 10,000).
- So the interview answer is: expand-around-center is the right default for bounded or typical inputs; reach for Manacher when inputs are large or adversarial.

## Limits
Plain character comparison: no case folding, no ignoring spaces or punctuation (a classic variant). Python strings, so "character" means code point (combining marks and emoji sequences are not grapheme-aware). The CLI skips brute force above 600 characters.
