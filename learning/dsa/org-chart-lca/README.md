# Org Chart Lowest Common Ancestor

Finds the closest shared manager of two employees in a general (N-ary) tree, three ways, cross-validated against each other.

## Run

```bash
python org_chart.py                  # sample pairs
python org_chart.py Alice Erin       # closest shared manager of two people
python -m pytest -q                  # 20 tests incl. randomized cross-validation
```

## Approaches

| Approach | Time per query | Space | Needs |
|---|---|---|---|
| `lca_path_to_root` | O(h) | O(h) | parent pointers |
| `lca_recursive` | O(n) | O(h) stack | root + child links only |
| `LcaIndex` (binary lifting) | O(log n) after O(n log n) build | O(n log n) | static tree |
| `lca_bst` | O(h) | O(1) | BST ordering |

**Recursive return value:** `None` = neither target below me; a node = a target found below, or the LCA (when two children both reported a hit) bubbling up unchanged. A node counts as its own ancestor, so LCA(Alice, Backend Mgr) is Backend Mgr.

## Testing

Hand-traced answers on a 12-person chart (same node, ancestor/descendant, cross-department, symmetry), different trees -> `None`, a 2,000-deep chain for the index, and 5 seeded random 200-node trees where all three methods must agree on 100 queries each.

## Caveat

`lca_recursive` assumes both targets exist under the root, and recurses to tree depth, so a very deep tree can hit Python's recursion limit (the path and index versions are iterative).

## Interview notes

- Explain the recursive return value out loud; that is what interviewers probe.
- Many queries on a fixed tree -> binary lifting (or Euler tour + sparse table for O(1)).
- BST: compare values and walk, no need to search both sides.
