# PixelGrid — 2D virtualized grid (500 × 100 = 50 000 cells)

Only cells intersecting the viewport (+ overscan) are in the DOM. Scrolling is throttled to one state update
per animation frame; row/column headers sit outside the scrolled box and are shifted by the scroll offset so
they stay aligned. Cells are positioned with `transform: translate(...)` inside a full-size spacer.

- `src/lib/viewport.ts` — pure window maths (`axisWindow`, `computeGridWindow`), clamps scroll to the real range.
- `src/lib/useScrollFrame.ts` — rAF-throttled scroll composable (injectable raf/caf).
- `src/components/GridView.vue` — the component (ARIA grid roles, spreadsheet column labels A..Z, AA...).

## Verified
`npx vitest run` — 28 tests (window maths, rAF throttling incl. unmount cancel, component rendering, header sync).

## NOT verified
- No mutation run and no real-browser (Chrome) scroll/FPS measurement for this project — jsdom only, so the
  "smooth scrolling" claim is not measured.
- Fixed row height / column width only; no frozen panes beyond the headers, no keyboard navigation.
