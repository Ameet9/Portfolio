# PopKit: a Teleport-based modal and toast manager (Vue 3)

A dependency-free overlay manager. Any component calls `openModal(Component, props)` or `toast.success('Saved')`. Stacking, focus-trapping, ESC handling and auto-dismiss are handled centrally.

```bash
npm install
npm run dev      # demo: a box with overflow:hidden that still shows its modals on top
npm test         # 26 tests (vitest + jsdom)
npm run build    # vue-tsc + vite build
```

```ts
const { openModal, toast } = useOverlay()
const id = openModal(ConfirmDialog, { title: 'Delete?', onConfirm: () => toast.success('Deleted') })
// the modal content emits `close` to close itself, or call closeModal(id)
```
Mount `<OverlayHost />` once, near the root.

## Design
| Piece | Choice and why |
|---|---|
| `Teleport to="#overlay-root"` | Renders outside the app tree, so a parent's `overflow:hidden` or `z-index` stacking context can't clip or bury it. If the page has no `#overlay-root`, the host creates it. |
| State is an **array** with ids | Stacking works from the start, and ids (not indexes) mean closing #2 can't hit #3 after a re-render. Modals and toasts share the same mechanism. |
| `<component :is v-bind>` | The host doesn't know what a "modal" looks like. Component definitions go through `markRaw` so Vue doesn't make them reactive. |
| Focus trap (`lib/focus.ts`) | On open it saves `document.activeElement` and focuses the first control. Tab and Shift+Tab wrap inside the dialog. On close it restores focus, unless the opener was removed. |
| ESC | One document listener, added in `onMounted` and removed in `onBeforeUnmount`. It closes only the topmost modal. |
| Toasts | Auto-dismiss timer. Hover or focus pauses it and resuming continues with the time *left*, not a full restart. `duration: 0` is sticky. At most 5 are shown, and the oldest is dropped. `role=alert` for errors, `role=status` otherwise. |
| Safety | Toast text is rendered with `{{ }}`, never `v-html`, and truncated at 500 characters. Duration is validated. |

## Verified (run, not assumed)
- 26 vitest tests pass. They cover ids, stacking, Teleport target, ESC topmost-only, listener cleanup, focus move and restore, Tab wrapping, a dialog with nothing focusable, an opener removed before close, toast timers, pause and resume with remaining time, sticky toasts, and no HTML injection.
- Mutation check: closing all modals on ESC, resetting the timer on resume, and dropping the listener removal make 4 tests fail. All were restored.
- `vue-tsc` and `vite build` OK (77 kB JS, 31 kB gzip).
- Real headless Chrome against the built app:
  - Three stacked modals rendered inside `#overlay-root`.
  - The centre of the top dialog was hit-testable, even though the demo's parent has `overflow:hidden` and its own stacking context.
  - Tab and Shift+Tab never left the top dialog.
  - Three ESC presses closed the modals one at a time.
  - Focus returned to the "Open modal" button.
  - A toast stayed past 4.5 s while hovered and went away after the mouse left.
- The only console message was a 404 (probably the favicon, not checked).

## Limits
- No screen-reader testing, only DOM and ARIA attribute checks.
- Focus trapping covers keyboard Tab. The page behind the modal is not marked `inert`, so a screen reader's virtual cursor can still reach it.
- Body scroll isn't locked while a modal is open.
- No enter or leave animations.
- Shared state is a module singleton (`useOverlay()`). Use `createOverlay()` if you need isolated instances, as the tests do.
