# RankTree: an AVL tree as a live leaderboard

A from-scratch AVL tree (self-balancing BST) wrapped as a leaderboard: `submit`, `rank`, `top`, `at_rank`, `remove`.

```bash
python demo.py            # plain BST vs AVL on sorted input, then the leaderboard
python bench.py           # rank via subtree sizes vs an in-order walk
python -m pytest -q       # 20 tests
```

## Design
- Nodes store `height` (so balance is O(1) to check) and `size` (subtree count).
- `rebalance` is called on the way back up from `insert` and `remove`. It applies one of four cases from the balance factor at the node and at its taller child:
  - LL: rotate right.
  - RR: rotate left.
  - LR: rotate the child left, then the node right.
  - RL: the mirror of LR.
- Keys are `(-score, name)`, so in-order walks give highest score first and ties are broken by name.
- `AVLTree(balanced=False)` is the plain BST of step 1, kept so the degeneration is visible.
- `rank_of` and `select` use the `size` field, so they are O(log n). The plan's `rank()` was an in-order walk (O(n)); this adds the "store subtree sizes" improvement it mentions.
- `inorder()` is iterative, so a 2000-deep plain BST can't blow the recursion limit.

## Measured
- Insert 1..5 in order: plain BST height 5, AVL height 3.
- 2000 sorted inserts: plain BST 3.7 s at height 2000, AVL 0.03 s at height 11.
- `rank()` timing, on the machine I ran it on:

| n | height | rank (subtree sizes) | in-order walk |
|---|---|---|---|
| 1,000 | 12 | 3.6 µs | 254 µs |
| 10,000 | 16 | 6.8 µs | 2.6 ms |
| 100,000 | 20 | 6.5 µs | 47 ms |

## Tests
- Rotations: exact pointer rewiring, plus rotate_left undoing rotate_right.
- All four imbalance cases.
- 3000 random inserts and removes, with `check_invariants()` (order, height, size and AVL balance) every 50 steps.
- `rank` and `select` checked against a sorted list.
- Leaderboard ranks checked against a brute-force sort under random updates.
- 20,000 strictly rising scores keep height at most 22.
- Mutation check: disabling either double-rotation case (LR or RL) makes 2 tests fail.

## Interview notes
- **Plain BST worst case:** O(n) per operation on sorted input, because it becomes a linked list.
- **Choosing the case:** the sign of the balance factor at the unbalanced node and at its taller child. A zig-zag needs a double rotation.
- **AVL vs red-black:** AVL is stricter, so lookups are slightly faster. Red-black does fewer rotations on insert and delete.

## Limits
- Not thread-safe.
- Recursive insert and remove are fine for AVL because the height is O(log n). The plain BST mode recurses to its full depth, so keep it small (the demo raises the recursion limit).
- Ties on equal scores are ordered by name, so the rank of tied players is stable but arbitrary.
- No persistence.
