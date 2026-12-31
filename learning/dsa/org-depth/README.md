# OrgDepth — tree diameter and maximum path sum (N-ary)

One iterative post-order pass each. Every node keeps only its height (or best downward gain) and a pointer to the best child, and the second-best child joins at the node that closes the path; the path is rebuilt once at the end, so the whole thing is O(n) (a first version that stored a path list per node was O(n²) on a 50 000-node chain and was replaced). Branches with non-positive gain are dropped in the path-sum version.

## Verified
`python -m pytest -q` — 161 tests: a hand-verified org chart (diameter 5; max path 31), a diameter that avoids the root, all-negative scores, a negative root that is not worth bridging, a 50 000-deep chain, 150 random trees against O(n²) brute-force oracles for both problems.  Mutation check: 15 mutants, 14 caught; the survivor (`>=` instead of `>` when comparing candidate sizes) only changes which of two equal answers is reported.

## NOT verified
- Paths may be returned in either direction; ties between equal answers are broken arbitrarily.
- Forests (several roots) are not handled — run it once per root.
