import type { Directive } from 'vue'

type Handler = (e: Event) => void
interface State { handler: unknown; listener: (e: Event) => void; timer: ReturnType<typeof setTimeout> | null; active: boolean }
const states = new WeakMap<HTMLElement, State>()

/**
 * v-click-outside="close": calls `close(event)` when a pointer goes down anywhere outside the element.
 * - Listens on `document` in the CAPTURE phase, so a component that calls stopPropagation() can't hide outside clicks from us.
 * - Uses event.composedPath(), computed at dispatch time, so a click on a node that gets removed by another handler (and so no longer
 *   `el.contains(target)`) is still correctly recognised as inside/outside.
 * - Arms itself one macrotask AFTER mount: the click that OPENED a popup would otherwise bubble to document and close it at once.
 * - The latest handler is always used (updated hook) without re-adding listeners. A non-function value is ignored, never thrown.
 * - Cleans up on unmount, including when unmounted before it armed.
 */
export const vClickOutside: Directive<HTMLElement, Handler> = {
  mounted(el, binding) {
    const state: State = {
      handler: binding.value, timer: null, active: false,
      listener: (e: Event) => {
        const path = typeof e.composedPath === 'function' ? e.composedPath() : []
        const inside = path.length ? path.includes(el) : el.contains(e.target as Node | null)
        if (!inside && typeof state.handler === 'function') (state.handler as Handler)(e)
      },
    }
    state.timer = setTimeout(() => {
      state.timer = null
      state.active = true
      document.addEventListener('pointerdown', state.listener, true)
    }, 0)
    states.set(el, state)
  },
  updated(el, binding) {
    const s = states.get(el)
    if (s) s.handler = binding.value
  },
  unmounted(el) {
    const s = states.get(el)
    if (!s) return
    if (s.timer !== null) clearTimeout(s.timer)
    if (s.active) document.removeEventListener('pointerdown', s.listener, true)
    states.delete(el)
  },
}
