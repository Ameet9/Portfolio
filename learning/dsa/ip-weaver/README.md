# IPWeaver — Restore IP Addresses (backtracking + pruning)

`restore_ips("25525511135")` → `255.255.11.135`, `255.255.111.35`. Choose a 1–3 digit octet → explore the rest → **un-choose** (`path.pop()`); an octet is validated *before* recursing (≤ 3 ASCII digits, ≤ 255, no leading zero except `"0"` itself). Early pruning: stop when `remaining > parts_left × 3` or `remaining < parts_left`. `restore_ips_traced` reports `explored / pruned / solutions`; CLI: `python ipweaver.py 25525511135` prints the addresses (stdout) and the counts (stderr).

| input | result | explored / pruned |
|---|---|---|
| `25525511135` | 2 addresses | 19 / 9 |
| `0000` | `0.0.0.0` | 5 / 5 |
| `1` | none | 1 / 1 (cut at the root) |
| `"1" * 10 000` | none | 1 / 1 — and even with pruning disabled the search is ≤ 121 nodes |

**Complexity:** at most 3 choices at each of 4 levels, so ≤ 1 + 3 + 9 + 27 + 81 = 121 nodes regardless of input length — O(1) in the search (reading/validating the string is O(n)). Pruning therefore doesn't change the big-O; it avoids exploring hopeless branches (the 40-digit case is rejected in 1 node vs. dozens without pruning — tested).

**Gotcha found while writing it:** `str.isdigit()` accepts `'²'` and Arabic-Indic digits, and `int('٣')` works — so `is_valid_octet` requires `isascii()` too (tested).

## Verification
125 pytest tests: the plan's examples, LeetCode cases, a 30-row octet table (boundaries 255/256, leading zeros, unicode digits, signs, spaces), length boundaries, 80 random strings and an **exhaustive** run over all binary strings up to length 8 compared to an independent oracle (every 3-dot placement judged by `ipaddress.IPv4Address`), pruning never changes answers, the ≤ 121-node bound, exact trace counts, CLI. 16 hand-made mutants: 12 caught first. Of the 4 survivors, an exact-trace test killed one (`prune too few`) and — for `size1 break` vs `continue` — the same test now pins the explored/pruned counts. Three remain and are **equivalent**: an unreachable `len ≤ 4` guard in `is_valid_octet` (a 4-digit string without a leading zero is ≥ 1000 anyway), the `i + size > n` slack (the pruning rule covers it), and the `isinstance` guard (`len()` raises the same `TypeError`).
