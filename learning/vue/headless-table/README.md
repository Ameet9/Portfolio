# HeadlessTable: sorting, filtering, paging and selection with no markup

A Vue 3 **headless** table: the `useTable` composable owns all the behaviour (multi-column stable sort, global and per-column filters, pagination, selection that survives paging and filtering) and renders nothing. A tiny renderless `<HeadlessTable>` component exposes it through a slot, and `App.vue` styles it as a plain accessible table. You bring the markup.

```bash
npm install
npm run dev        # demo
npm test           # 19 vitest tests
npm run build      # vue-tsc + vite build
```

## Idea (`src/lib/useTable.ts`)
- **Headless means separating behaviour from presentation.** The state, derived rows and event handlers live in one composable; the template is yours, so the same logic can drive a `<table>`, a card grid or a virtual list.
- **Pipeline:** `data -> filter -> sort -> page`, each a `computed`, so only the stage whose input changed recomputes.
- **Sorting:** click cycles asc, desc, none; Shift+click adds a column to a multi-sort; sorting is **stable** (ties keep original order, tracked with the original index); numbers compare numerically, strings naturally (`file2 < file10`), dates by time; **empty values always sort last, in both directions**.
- **Selection** is a set of row ids, not row positions, so it survives paging, sorting and filtering. Ids of rows that leave the data are dropped.
- **Accessibility:** `headerProps(key)` returns `aria-sort`, `tabindex` and click/Enter/Space handlers; the select-all checkbox supports the indeterminate state.
- **Safety:** cells are rendered with text interpolation, never `v-html`. A test renders `<img src=x onerror=...>` as text and confirms no `<img>` element exists.

## Verified
- **19 tests:** value comparison; sort cycle, numeric sort, nil-last in both directions, stability, multi-sort, plain-click reset, non-sortable columns, no mutation of the source; search resetting the page, combined filters, page clamping, empty result, shrinking data, invalid page size; selection across paging/filtering, select-all toggle, removed rows; keyboard handling; slot rendering and XSS escaping; reaction to a changed `data` prop. `vue-tsc` and `vite build` pass (76 kB, 30 kB gzipped, including Vue).
- **Real Chrome check** of the built demo: sorting by salary ascending and descending gave correctly ordered values, Enter on a focused header sorted it, searching "ada" gave 6 rows on one page, select-all-on-page selected 8, selection survived Next then Prev (8 boxes still checked).
- **A bug the browser check found:** the demo showed `2017-12-31` for a date of 2018-01-01 because `toISOString()` converts to UTC. Fixed by formatting with local date parts.
- The only console message left is a 404 for `favicon.ico`.

## Limits
- All processing is client-side on the full array: fine for thousands of rows, not for 100k. Server-side sorting and paging would need `useTable` to accept async pages.
- Not virtualised; the demo does not implement column resizing, reordering, or grouping.
- `columns` and `options` are read once. To change them, give `<HeadlessTable>` a new `:key`.
- I did not test with a screen reader; the ARIA attributes follow the usual sortable-table pattern but are unverified in practice.

## Interview answers
- **Headless vs component library:** a library ships markup and styles you override; headless ships behaviour and accessibility only (TanStack Table, Headless UI, Radix).
- **Why composables:** reusable stateful logic without inheritance or mixins' name collisions.
- **Why selection by id:** row positions change when sorting, filtering or paging.
- **Why stable sort?** Multi-column sorting and user expectations depend on ties not reshuffling.
