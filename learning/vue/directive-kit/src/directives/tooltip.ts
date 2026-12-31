import type { Directive } from 'vue'

interface State { text: string; place: 'top' | 'bottom'; tip: HTMLElement | null; id: string; off: () => void }
const states = new WeakMap<HTMLElement, State>()
let seq = 0

function position(el: HTMLElement, s: State): void {
  const tip = s.tip
  if (!tip) return
  const r = el.getBoundingClientRect()
  tip.style.position = 'fixed'
  tip.style.left = `${r.left + r.width / 2}px`
  tip.style.top = s.place === 'top' ? `${r.top - 8}px` : `${r.bottom + 8}px`
  tip.style.transform = s.place === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)'
}

function show(el: HTMLElement, s: State): void {
  if (s.tip || !s.text) return                       // already visible, or nothing to say
  const tip = document.createElement('div')
  tip.id = s.id
  tip.setAttribute('role', 'tooltip')
  tip.textContent = s.text                           // text, never HTML: the tooltip text may come from user data
  tip.style.cssText = 'pointer-events:none;z-index:9999;background:#222;color:#fff;font:12px system-ui;padding:4px 8px;border-radius:4px;max-width:240px'
  document.body.appendChild(tip)
  s.tip = tip
  el.setAttribute('aria-describedby', s.id)
  position(el, s)
}

function hide(el: HTMLElement, s: State): void {
  if (!s.tip) return
  s.tip.remove()
  s.tip = null
  el.removeAttribute('aria-describedby')
}

/**
 * v-tooltip="'Save your work'" (or .bottom). Shown on hover and keyboard focus, hidden on leave/blur/Escape.
 * Keeps the text live while open, removes the bubble if the text becomes empty, and always removes it on unmount.
 */
export const vTooltip: Directive<HTMLElement, string | null | undefined> = {
  mounted(el, binding) {
    const s: State = { text: binding.value ?? '', place: binding.modifiers['bottom'] ? 'bottom' : 'top', tip: null, id: `tt-${++seq}`, off: () => {} }
    const on = () => show(el, s)
    const off = () => hide(el, s)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') off() }
    el.addEventListener('mouseenter', on)
    el.addEventListener('focus', on)
    el.addEventListener('mouseleave', off)
    el.addEventListener('blur', off)
    el.addEventListener('keydown', esc)
    s.off = () => {
      el.removeEventListener('mouseenter', on); el.removeEventListener('focus', on)
      el.removeEventListener('mouseleave', off); el.removeEventListener('blur', off); el.removeEventListener('keydown', esc)
      hide(el, s)
    }
    states.set(el, s)
  },
  updated(el, binding) {
    const s = states.get(el)
    if (!s) return
    s.text = binding.value ?? ''
    if (!s.text) hide(el, s)
    else if (s.tip) { s.tip.textContent = s.text; position(el, s) }
  },
  unmounted(el) {
    const s = states.get(el)
    s?.off()
    states.delete(el)
  },
}
