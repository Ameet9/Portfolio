# WindowPane — list virtualization from scratch (React 18)

Rendering 50,000 rows creates 100,000 DOM nodes. Virtualization renders only what is on screen:

1. A **spacer** `div` of height `count × rowHeight` makes the scrollbar behave as if every row exists.
2. `computeWindow({scrollTop, viewportHeight, rowHeight, count, overscan})` — a **pure function** — returns the row range `[start, end)`:
   `first = floor(scrollTop/rowHeight)`, `last = ceil((scrollTop+viewport)/rowHeight)`, widened by `overscan` rows so fast scrolling doesn't flash blanks. The scroll value is clamped so rubber-band/overscroll values cannot produce an empty window.
3. Rows are `position:absolute; top: index × rowHeight` inside the spacer.
4. The scroll handler stores the newest `scrollTop` but updates React state **at most once per animation frame** (`requestAnimationFrame`), cancelled on unmount.
5. Accessibility basics: `role="list"`/`listitem` and `aria-rowcount` = the real total (a virtualized list otherwise lies to screen readers). Known gap: Ctrl+F and screen-reader "read all" only see rendered rows.

`NaiveList` renders everything, for the "before" measurement. `?mode=naive|virtual&n=50000` selects what the demo page shows.

## Measured in real Chrome (headless Chrome via puppeteer-core, production build, one run each, this machine)
| | DOM nodes | rows in DOM | JS heap | load + first paint |
|---|---|---|---|---|
| naive, 50,000 rows | 100,014 | 50,000 | 64 MB | 3,152 ms |
| virtual, 50,000 rows | 55 | 20 | 5 MB | 582 ms (cold; 329 ms in the next run) |
| virtual, 500,000 rows | 55 | 20 | 30 MB (the 500k item array) | 329 ms |

Scrolling to 50 % and 100 % showed the correct rows (`24992..25007`, `49985..49999`; and `249992..` / `499985..499999` for 500k) with no blank gap. A storm of 300 `scrollTop` jumps in ~1 s kept a median frame gap of 6.9 ms and a worst of ~23 ms (headless, no GPU, so frame timings are only indicative).
The Profiler comparison suggested in the brief was **not** done; the numbers above are wall-clock and DOM counts, not React Profiler output.

## Verification
- 16 vitest tests pass (`tsc` and `vite build` clean): window maths at top/middle/bottom/partial rows/empty/tiny lists, a property sweep proving every viewport row is covered for ~2,000 scroll positions, 200 scroll events → exactly one scheduled frame and one render with the newest value, row positioning, unmount cancels the frame, hostile text stays text.
- Mutation checks, all caught: `floor→ceil`, `ceil→floor` for the end, overscan ignored, no rAF throttle, no cancel on unmount, stale scroll value, rows not offset. **One mutant (no overscroll clamp) survived my first tests**: I only asserted `end`, but without the clamp `start` jumped past `end` and the list would be empty; I added the exact-window assertion and re-checked that it is now caught.
- Not done: variable row heights (needs measured heights and a cumulative-offset cache), keyboard navigation, scroll anchoring when items are inserted above, `ResizeObserver` for a responsive viewport height.
