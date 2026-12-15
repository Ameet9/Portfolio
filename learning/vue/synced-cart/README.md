# Synced Cart (Vue 3)

A small cart whose state stays in sync across every open tab of the same origin, with no server.

```bash
npm install
npm test         # 10 vitest tests, using Node's real BroadcastChannel
npm run build    # vue-tsc + vite build
npm run dev      # open it in two tabs side by side
```
The unit tests exercise real `BroadcastChannel` message passing between two store instances. I did **not** drive two real browser tabs; do that once manually (add in one tab, watch the other, check the "Updated from another tab" pill).

## Layout
- `lib/cart.ts`: pure cart logic (add / set qty / remove / total in integer cents, input sanitising). No Vue, no sync.
- `lib/useCartSync.ts`: the composable. Reactive state + localStorage persistence + BroadcastChannel. Storage and channel are injected, so tests need no browser.
- `components/App.vue`: UI and the "last synced from another tab" indicator.

## Decisions
- **No feedback loop by construction.** Only local actions call `commit()` (persist + broadcast). A received doc is assigned straight into state and never goes through `commit()`, so nothing is re-broadcast. A `watch(cart)`-based version would need an `isApplyingRemote` flag and `flush: 'sync'` to be safe; I avoided watching altogether. Tested: after one add, both tabs sit at version 1.
- **Versioned documents.** Every commit bumps `version` and stamps the tab id. A tab accepts an incoming doc only if its version is higher (ties broken by tab id, so all tabs agree on the winner). That stops a delayed message or stale storage from clobbering newer state.
- **localStorage is the durable copy**, BroadcastChannel the live signal: a tab opened later never saw the old messages, so it loads from storage.
- **Incoming data is untrusted.** Messages and stored JSON are validated and sanitised (types, integer cents, qty 1-99, no duplicate ids); corrupt storage means an empty cart.

## Limits
- **Concurrent edits are last-writer-wins on the whole cart**, not merged: if two tabs edit within the same instant, one tab's change is lost. A real fix is per-line CRDT/operation messages.
- Same browser profile and origin only. Cross-device sync needs a backend (WebSocket/polling).
- `BroadcastChannel` is unavailable in very old browsers; no `storage`-event fallback implemented.
- Products are hard-coded; no checkout.
