# SortableKit — drag-and-drop sortable list, no library

Pointer drag (grab the handle) and full keyboard operation (Space lifts, ArrowUp/Down moves, Space drops,
Escape cancels) with a polite live region announcing each step. The list shows a live preview while
dragging and only calls `onChange` on drop.

- `src/lib/reorder.ts` — pure `move`, `dropIndex` (pointer Y vs. midpoints of the *other* rows), `dragReducer`.
- `src/SortableList.tsx` — the component.

## Verified
`npx vitest run` — 37 tests (pure helpers, reducer, keyboard flow, pointer flow with faked layout). Mutation
check: 22 mutants, 21 caught; the survivor (`drop` vs `cancel` action on commit) is equivalent — both reducers
return `idle`.

## NOT verified
- jsdom has no layout: pointer tests fake `getBoundingClientRect`. No real-browser check and no touch-device test.
- No auto-scroll while dragging near the viewport edge, no drag overlay/animation, vertical lists only.
