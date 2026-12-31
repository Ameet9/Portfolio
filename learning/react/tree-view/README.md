# TreeView — virtualised nested file explorer (React 18, no virtualisation library)

Recursive tree → **flat visible-row list** → hand-rolled windowing (spacer of `rows × rowHeight`, only the rows in view are mounted, each positioned with `translateY(index × rowHeight)`).

* `lib/tree.ts` — `generateTree(5000, seed)` (deterministic, random depth ≤ 8), `flattenVisibleTree(tree, expandedIds)` → `{id, depth, isFolder, expanded, posInSet, setSize, parentId}` rows. Iterative (a 20 000-deep tree does not overflow the stack); an expanded id on a collapsed ancestor, or on a *file*, is ignored.
* `lib/virtual.ts` — `computeWindow` (visible slice + overscan, scrollTop **clamped** to the real scroll range because collapsing can shrink the list under the scrollbar), `scrollTopToReveal`, `anchorScrollTop`.
* `lib/useTreeState.ts` — the hook: immutable `Set` updates, memoised `rows`.
* `components/VirtualTree.tsx` — ARIA tree (`role=tree/treeitem`, `aria-level/posinset/setsize/expanded`), keyboard (↑ ↓ Home End, → expand / go to first child, ← collapse / go to parent, Enter/Space). Keyboard focus uses **`aria-activedescendant`** on the container instead of moving DOM focus, because the focused row can be unmounted by windowing.
* `components/PlainTree.tsx` — the step-1 baseline (recursive, local state per node).

## Checked in real Chrome (headless, `vite build` output, 5 000 nodes, all folders expanded → 5 000 rows)
* 23 `treeitem` nodes in the DOM for 5 000 visible rows; spacer height 120 000 px.
* At 6 scroll positions (top, middle, very bottom) the rendered rows always covered the whole viewport (no blank gaps).
* Collapsing a folder in the middle of the list: its on-screen y-position and `scrollTop` did not move (347.4 px before and after).
* Keyboard: after 25 collapse/next steps the list was non-empty, the active row was rendered; `End` rendered and fully revealed the last row.
* 60 programmatic scroll frames took 413 ms in total (≈ 7 ms/frame, includes my script's `rAF` waits — a rough smoke number, not a profile).
* The only console error was a 404 (favicon). I did not run a Lighthouse/DevTools performance profile and did not compare against `react-window`.
* The "plain recursive" contrast is weak in the demo: it starts collapsed (413 root rows) and I did not measure expanding thousands of nodes in it.

## Honest notes
* Fixed row height only. Variable heights would need a prefix-sum offset cache + measurement (not built).
* `anchorScrollTop` is mostly a safety net here: the toggled row's index doesn't change, so the actual anti-jump work is done by clamping + not touching `scrollTop` unless it differs. The test that fails if the layout effect's scroll sync is removed is the clamping one.
* Find-in-page / screen readers only see the mounted rows (the usual virtualisation trade-off); `aria-setsize/posinset` partly compensate for AT users.

## Verification
36 vitest tests: generator determinism/size/depth variety, flatten cases (nested, collapsed ancestors, file ids, empty folder, 20 000-deep tree, 5 000 nodes), window math (edges, clamping, partial rows, overscan bound, invalid height), scroll helpers, hook immutability and referential stability, component (23-ish rows for 5 000, scroll swaps window and positions by real index, click/aria, keyboard, empty tree). 22 hand-made mutants: 21 caught first time; the survivor (expanded *file* id treated as open) is killed by a new test. `tsc` + `vite build` pass.
