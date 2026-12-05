# GridFlow: draggable & resizable dashboard widgets (Vue 3)

A tiny react-grid-layout: drag a widget by its header, resize it by the bottom-right corner, layout persisted to `localStorage`.

```bash
npm install
npm run dev
npm test        # vitest: layout maths, snapping, clamping, storage, debounce
npm run build   # vue-tsc type-check + vite build
```

## Structure
- `src/lib/layout.ts`: **pure** maths (`DragSession`, `snapWidget`, `clampToContainer`, `keyboardStep`). No DOM, no Vue, fully unit-tested.
- `src/lib/storage.ts`: `debounce` (with `flush`/`cancel`), validating `parseWidgets`, safe load/save.
- `components/Widget.vue`: absolutely positioned widget; emits `begin` (mouse down on header or handle) and `key`.
- `components/Dashboard.vue`: owns state and window listeners; wiring only.

## Decisions worth explaining
- **Drag = a small state machine on the window.** `mousedown` records the start widget and pointer; `mousemove`/`mouseup` are listened for on `window`, so the drag survives the cursor leaving the element; `mouseup` (and unmount) removes them. Positions are computed from the **start state plus total delta**, never incrementally, so clamping and rounding cannot drift (tested).
- **`ResizeObserver`, not `window.resize`.** It fires when *this element* changes size (collapsing side panel, split pane, the demo's resizable canvas), not only when the browser window does.
- **Debounce persistence, not the visual update.** The drag updates state synchronously on each `mousemove`; only the `localStorage` write is debounced (300 ms). Synchronous writes on every move would block the main thread and jank the drag. Unmount `flush`es so the last drag is not lost.
- **`ref` vs `reactive`:** the widget array is a `ref` because it is replaced wholesale (reset, clamp on resize), and `reactive` loses reactivity when reassigned or destructured. `.value` also marks every read/write.
- **Snap on drop** to a 20px grid, clamped so snapping can't push a widget out or below minimum size.
- **Keyboard accessibility:** headers are focusable; arrows move one grid step, Shift+arrows resize. A mouse-only drag UI is otherwise unusable without a pointer.
- **Untrusted storage:** persisted JSON is validated (shape, finite numbers, duplicate ids) and sizes are clamped.

## Limits (honest)
- The pure logic and the type-check/build are verified; the **mouse interaction itself was not exercised in a real browser** here (no DOM test environment is installed in this repo).
- Mouse events only (no touch; Pointer Events would unify mouse/touch/pen).
- Clamping on container shrink permanently rewrites the layout; a production grid would keep the intended layout and derive a clamped one.
- No collision handling, so widgets can overlap, and no screen-reader announcements for moves.
