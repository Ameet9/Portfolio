# Task Board: Angular CDK virtual scroll + drag and drop

5,000 tasks in a `<cdk-virtual-scroll-viewport>`, reorderable by drag, filterable by status, order persisted to `localStorage`.

```bash
npm install
npm start                          # ng serve
CHROME_BIN=<path to chrome> npx ng test --watch=false --browsers=ChromeHeadless    # 19 tests
npx ng build                       # 270 kB initial (74 kB gzip)
```

## The hard part: three different indices
| Index | Where it comes from |
|---|---|
| rendered index | what CDK drag-drop reports (`previousIndex`/`currentIndex`): position among the rows **currently in the DOM** |
| view index | position in the *filtered* list |
| logical index | position in the full 5,000-item array |

`drop()` adds `viewport.getRenderedRange().start` to turn rendered into view indices. `moveTask()` (`reorder.ts`, pure) then converts a view move into a move in the full array by anchoring on the task at the target position, not by splicing at an index. Hidden tasks keep their relative order, and the filtered view afterwards equals a plain array-move of the old view. Splicing the full array at the view index would move the wrong task as soon as a filter is active (a test shows this).

## Verification
- **19 unit tests** (Karma, headless Chrome): `moveTask` against array-move in both directions; a 500-iteration randomized property test (nothing lost/duplicated, filtered view == array-move of the view, hidden tasks keep their order); invalid indices ignored; saved-order restore; storage that is corrupt, hostile, throwing, or absent; the component renders < 60 of 5,000 rows; `move()` persists; `reset()`.
- **Real browser check** (headless Chrome driven by puppeteer-core, production build):
  - DOM rows: **15 with virtual scroll vs 5,000 without** (toggle in the UI).
  - Scrolled to row ~1500, dragged a row 3 places down with real mouse events: it moved from logical index 1501 to 1504 as expected; 5,000 unique ids saved; after a page reload the order was still there.
- A bug only the browser run caught: `OrderStorage` had a default constructor parameter, which Angular's DI cannot resolve (`Error: invalid`, blank page) while every unit test passed because they supplied a ready-made instance. Fixed with an `ORDER_STORE` injection token; a regression test now builds the service through the injector.

## Choices worth knowing
- `cdkDropList` sits on the viewport itself and `cdkDrag` on the `*cdkVirtualFor` rows.
- `ROW_HEIGHT` (48) must equal the CSS height with `box-sizing: border-box` and no margins, or scrollbar size and visible range drift.
- Persistence stores only the id order, validated on load (array of integers, bounded length). Quota errors or disabled storage degrade to "works, doesn't persist".
- "Rows in DOM" is shown live in the header so you can see the virtualization.

## Limits
- Dragging past the edge of the viewport relies on CDK's own auto-scroll; I only tested a 3-row drag within the viewport.
- Not tested: touch input, keyboard reordering (CDK has no built-in keyboard drag), screen-reader announcements.
- Status is fixed per generated task (no editing), and there is no backend.
