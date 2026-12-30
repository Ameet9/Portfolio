# WordGuard — multi-pattern scanner (Aho-Corasick)

Feed it banned words or alert phrases; one pass over the text reports **every** occurrence (overlapping ones too) with position and pattern.
(`../zen-match` is an earlier, different use of the same family of ideas.)

```
python wordguard.py --words "darn,heck" --text "oh HECK no"            # 3-7  heck  'HECK'   (exit 1 if any match)
python wordguard.py --words @words.txt --censor < input.txt             # masks matches, keeps length
python wordguard.py --words ass --text "class ass" --whole-words        # avoids the "Scunthorpe problem"
```

## How it works
1. **Trie** of all patterns; terminal nodes remember which pattern(s) end there.
2. **Failure links** by BFS: for a node, the longest proper suffix of its path that is also a trie prefix — KMP's failure function generalised to a trie. BFS order guarantees a node's target is shallower and already final.
3. **Output (dictionary-suffix) links** jump to the nearest suffix node that ends a pattern, so `she` also reports `he`.
4. **Scan**: follow edge, else fall back along failure links; report the node and its output-link chain at each position.

Case-insensitive matching folds **per character** and keeps an origin map: `casefold('ß') == 'ss'` changes length, so folding the whole string would shift every later offset (test: `Straße` vs pattern `strasse`).

## Measured (`python bench.py`; 1.12 MB of random words; pure Python, one run per row)
| patterns | Aho-Corasick | loop of `str.find` | `re` alternation |
|---|---|---|---|
| 10 | 0.73 s | 0.01 s | 0.12 s |
| 100 | 0.75 s | 0.05 s | 1.02 s |
| 500 | 0.79 s | 0.28 s | 6.0 s |
| 1,000 | 0.92 s | 0.57 s | 12.7 s |
| 2,000 | 0.99 s | 1.18 s | 24.6 s |
| 5,000 | 1.17 s | 2.87 s | – |
| 10,000 | 1.02 s | 5.59 s | – |

**Honest reading:** the Aho-Corasick time is nearly **flat** as patterns grow (what the theory promises), but in *pure Python* `str.find` runs in C, so the automaton only wins above roughly **1,500–2,000 patterns** here (5.5× at 10,000). At 500 patterns it is ~3× *slower* than the naive loop — the "40× faster at 500 patterns" figure is not what I measured. A C-backed implementation (e.g. `pyahocorasick`) would shift the crossover down; I did not measure one. Against a regex alternation the automaton wins from 100 patterns (the regex is slower than `str.find` too).

## Verification
- 136 pytest tests pass: 120 random pattern/text cases against the naive oracle (including overlapping and suffix patterns), classic `she/he/hers/his`, Unicode folding, whole-word mode, censor, validation, a 900-character chain, and the CLI. One of my own CLI assertions had the wrong offset; the tool was right.
- Mutation checks caught: output links not followed, all failure links to root, no fallback walk on mismatch, no origin map for folding, dictionary-link ignoring a node's own outputs, whole-word right boundary. (A mutant that skipped the `out[node]` shortcut survived because it is equivalent: the loop reaches the same nodes via the links.)
- Limits: patterns are rebuilt, not updated incrementally (adding a word means rebuilding the automaton — batch updates or shard in practice); child maps are Python dicts (memory-heavy for 100k+ patterns; arrays or double-array tries would cut it); whole-word mode uses `isalnum`/`_`, which is not a full Unicode word-boundary algorithm; no leetspeak/obfuscation handling (`b4d`).
