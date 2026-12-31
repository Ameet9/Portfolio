# AlienScript — alien dictionary (topological sort)

Derives the letter order from a sorted word list: compare **adjacent** words only, take the **first** differing letter pair as an edge `x → y` (counted once even if derived repeatedly), reject `"abc"` before `"ab"` as an invalid prefix (not a cycle), then Kahn's algorithm. Letters with no constraints still appear in the output; a result shorter than the letter set means a cycle. Ties are broken alphabetically so the answer is deterministic. O(total characters + V + E).

## Verified
`python -m pytest -q` — 193 tests incl. 120 random hidden alphabets (sorted word lists must yield an order that sorts them) and 60 random unsorted lists compared with exhaustive permutation search for existence. Mutation check: 13 mutants, all caught.

## NOT verified
- Returns one valid order, not all of them (counting/enumerating orders is not implemented).
- Words are treated as sequences of single characters; multi-codepoint graphemes are not handled.
