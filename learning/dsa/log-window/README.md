# Log Window: Minimum Window, generalised from characters to log lines

Finds the smallest contiguous block of log lines containing every keyword, using the same sliding-window algorithm as Minimum Window Substring.

```bash
pytest                      # 17 tests
python cli.py app.log ERROR timeout "db-7"
python cli.py app.log ERROR timeout retry --any 2     # at least 2 of the 3
```

## Design
- One algorithm, any unit. `min_window(items, need)` takes a list of per-position `Counter`s: a character contributes itself, a log line contributes the keywords it contains. `min_window_string` (LeetCode 76) and `search_lines` are thin wrappers, so the "generalise chars -> lines" step is literally changing what an item is.
- `need` = required counts, `window` = counts currently inside, `have` = number of needed types currently satisfied. `have` changes only when a count **crosses** its threshold (up when adding, down when removing), so validity is an O(1) integer check, and surplus occurrences can't inflate it. Both pointers only move forward: O(total tokens).
- `min_types=K` relaxes validity to "at least K types satisfied" (the follow-up question), changing only the comparison.
- `min_window_brute` is the oracle. The tests compare it with the sliding window on 1,500 random string/target pairs and 800 random "K of N types" cases, which catches the classic `have` off-by-ones. Ties go to the earliest window in both.

## Behaviour to know
- Keyword match is a case-insensitive **substring** (`err` also matches `error`); counts are per line. No regex, so no pathological patterns.
- The CLI reads at most 50 MiB and exits 2 on unreadable files or bad input, 1 when no block matches.
- Per-line counters are held in memory, so very large logs would need a streaming variant (a deque of lines in the window).
- `dsa/substring-sliding-window` already has a character-only min-window; this project is the generalised, oracle-tested version.
