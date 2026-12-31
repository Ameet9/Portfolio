# DirectiveKit

Three small Vue 3 custom directives, each with the edge cases that usually bite. Install all with `app.use(DirectiveKit)` or import them individually.

| directive | what it does |
|---|---|
| `v-click-outside="fn"` | calls `fn(event)` on a pointer-down outside the element. `document` listener in the **capture** phase (survives `stopPropagation`), decided with `event.composedPath()` (a click on a node removed mid-dispatch still counts as inside), arms one macrotask after mount, always uses the latest handler, ignores a non-function value, cleans up on unmount even if unmounted before arming. |
| `v-tooltip="text"` / `.bottom` | shows on hover **and keyboard focus**, hides on leave/blur/Escape, `role="tooltip"` + `aria-describedby`, text inserted as **text, never HTML**, live text updates, removed on unmount (no orphan bubbles), no duplicates on repeated enter events. |
| `v-permission="'admin'"` or `="['admin','editor']"` (any of) | without permission the element is hidden **and made inert** (`hidden`, `display:none`, `inert`, `aria-hidden`); restored (with its original inline style/attributes) reactively when permissions change. `can()` and `setPermissions()` are exported. |

```
npm ci
npm test         # 27 vitest tests (jsdom + @vue/test-utils)
npm run build    # vue-tsc + vite build
npm run dev      # demo page
```

## `v-permission` is UX, not security
The element and its text stay in the DOM, and anyone can edit the store in devtools or call the API directly. Every protected action must be enforced on the server. For markup that must be *absent*, use `v-if="can('admin')"`.

**A bug I hit:** my first version removed the element and left a comment placeholder. That works until Vue itself removes or swaps the node (`v-if`/`v-else`, `v-for`): Vue looks up `el.parentNode`, finds `null` and throws. A directive must not detach a node Vue owns, so it now hides + inerts it, and a test covers the `v-if` case.

## Verified
- 27 tests pass; `vue-tsc` and the production build pass.
- Mutation checks: all 10 `v-permission` mutants caught (each of hidden/inert/display/aria-hidden, restore of style/aria/pre-hidden state, any→all, required-value change ignored, not reactive). For click-outside and tooltip, 9 of 11 mutants were caught (bubble instead of capture, `contains` instead of `composedPath`, stale handler, leaked listener, uncleared timer, `innerHTML`, duplicate tips, no cleanup, aria left behind, no live update). Two did not die:
  - **No arming delay** after mount: with `pointerdown` + capture, the opening gesture can't reach the new listener anyway (a popup opened by `click` mounts after `pointerdown`), so the delay is defensive and no test can tell it from its absence.
  - **Watcher not stopped on unmount** in `v-permission`: only a memory leak, not observable from a test.
- **Real Chrome** (puppeteer-core, production build): the menu stays open after the opening click and after a click inside, closes on an outside click; the tooltip shows on real hover (and hides on leave) and on keyboard focus with `aria-describedby`, and Escape closes it; role switching guest → editor → admin shows/hides the right buttons, and `focus()` on a concealed button does not move focus (the inert flag works in a real browser, which jsdom cannot check).

## Not verified / limits
- Tooltip placement has no collision handling (it can clip at viewport edges) and does not follow scrolling while open.
- No SSR run (the directives use `document`, so they should only run client-side; Vue skips directives during SSR rendering, untested here).
- Touch devices: `pointerdown` is used, but no real touch test was done. Chrome only.
