import { reactive, shallowReactive, watch, type Directive, type WatchStopHandle } from 'vue'

/** The current user's permissions. Replace from your login/session code with setPermissions(). */
const granted = reactive(new Set<string>())
export function setPermissions(perms: readonly string[]): void {
  granted.clear()
  perms.forEach((p) => granted.add(p))
}
export function can(required: string | readonly string[]): boolean {
  const list = typeof required === 'string' ? [required] : required
  return list.some((p) => granted.has(p))            // array = ANY of these; an empty list grants nothing
}

interface Saved { display: string; hidden: boolean; inert: boolean; ariaHidden: string | null }
interface State { req: { value: string | readonly string[] }; saved: Saved | null; stop: WatchStopHandle }
const states = new WeakMap<HTMLElement, State>()

function conceal(el: HTMLElement, s: State): void {
  if (s.saved) return
  s.saved = { display: el.style.display, hidden: el.hidden, inert: el.hasAttribute('inert'), ariaHidden: el.getAttribute('aria-hidden') }
  el.hidden = true
  el.setAttribute('inert', '')                                    // not focusable, not clickable, skipped by assistive tech
  el.style.display = 'none'                          // beats CSS that sets `display` on the element and would defeat [hidden]
  el.setAttribute('aria-hidden', 'true')
}

function reveal(el: HTMLElement, s: State): void {
  const v = s.saved
  if (!v) return
  el.hidden = v.hidden
  el.toggleAttribute('inert', v.inert)
  el.style.display = v.display
  if (v.ariaHidden === null) el.removeAttribute('aria-hidden')
  else el.setAttribute('aria-hidden', v.ariaHidden)
  s.saved = null
}

/**
 * v-permission="'admin'" or v-permission="['admin','editor']" (any of).
 * Without permission the element is hidden AND made inert (hidden attribute, display:none, inert, aria-hidden); it comes back
 * reactively when permissions change, with its previous inline style restored.
 *
 * Design note (a bug I hit): my first version REMOVED the element and left a comment placeholder. That breaks Vue itself: when the
 * element is later removed or replaced by `v-if`/`v-for`, Vue looks up `el.parentNode`, finds null and throws. A directive must not
 * detach the node Vue owns. If you need the markup absent from the DOM, use `v-if="can('admin')"` in the template.
 *
 * IMPORTANT: this is UX, not security. The element and its text stay in the DOM and anyone can edit the store in devtools or call the
 * API directly; every protected action must be re-checked on the server.
 */
export const vPermission: Directive<HTMLElement, string | readonly string[]> = {
  mounted(el, binding) {
    const req = shallowReactive({ value: binding.value })
    const state: State = { req, saved: null, stop: () => {} }
    state.stop = watch(() => can(req.value), (ok) => (ok ? reveal(el, state) : conceal(el, state)), { immediate: true, flush: 'sync' })
    states.set(el, state)
  },
  updated(el, binding) {
    const s = states.get(el)
    if (s) s.req.value = binding.value
  },
  unmounted(el) {
    const s = states.get(el)
    if (!s) return
    s.stop()
    states.delete(el)
  },
}
