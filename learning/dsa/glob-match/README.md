# GlobMatch — wildcard matching (`*`, `?`) by recursion → memo → table → rolling row

Four implementations of LeetCode-44-style matching, plus `list_matches(directory, pattern)` / a CLI (`python globmatch.py <dir> <pattern>`) that uses the table version instead of `fnmatch`. Hidden files need an explicit leading `.` in the pattern, as in a shell. Indices rather than slices keep the memo version O(1) per state; the rolling version keeps one row (O(len(p)) space).

## Verified
`python -m pytest -q` — 315 tests: 27 hand-picked cases × 4 implementations, 200 random strings/patterns compared with `fnmatch.fnmatchcase`, regex metacharacters taken literally, pathological input, 3000-character inputs, the CLI. `python bench.py`: n=22 → recursive 2.4 s, memo 0.45 ms, table 0.17 ms. Mutation check: 17 mutants, all caught.

## NOT verified
- No character classes (`[abc]`), no escaping of `*`/`?`, no `**` or path-separator semantics.
- The CLI lists one directory (not recursive) and was only tested on temp directories.
