import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import OverlayHost from './components/OverlayHost.vue'
import { createOverlay, DEFAULT_TOAST_MS, MAX_TOASTS } from './lib/overlay'
import { trapTab } from './lib/focus'

const Form = defineComponent({
  props: { title: String },
  emits: ['close'],
  setup(props, { emit }) {
    return () =>
      h('div', [
        h('h2', props.title),
        h('input', { id: 'first' }),
        h('button', { id: 'last', onClick: () => emit('close') }, 'Close me'),
      ])
  },
})

let wrapper: VueWrapper | null = null
function setup() {
  const overlay = createOverlay()
  wrapper = mount(OverlayHost, { props: { overlay }, attachTo: document.body })
  return overlay
}
const q = (s: string) => document.body.querySelector<HTMLElement>(s)
const all = (s: string) => document.body.querySelectorAll<HTMLElement>(s)
const key = (k: string, init: KeyboardEventInit = {}) => {
  const target = (document.activeElement as HTMLElement) ?? document.body
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(e)
  return e
}

beforeEach(() => { document.body.innerHTML = '' })
afterEach(() => { wrapper?.unmount(); wrapper = null; vi.useRealTimers() })

describe('state (composable)', () => {
  it('gives every entry a unique id, and closing one leaves the others alone', () => {
    const o = createOverlay()
    const a = o.openModal(Form), b = o.openModal(Form), c = o.openModal(Form)
    expect(new Set([a, b, c]).size).toBe(3)
    expect(o.closeModal(b)).toBe(true)
    expect(o.state.modals.map((m) => m.id)).toEqual([a, c])
    expect(o.closeModal(b)).toBe(false)
  })
  it('modals and toasts share one id space and one stack mechanism', () => {
    const o = createOverlay()
    const m = o.openModal(Form), t = o.toast.info('hi')
    expect(m).not.toBe(t)
  })
  it('caps visible toasts, dropping the oldest', () => {
    const o = createOverlay()
    for (let i = 0; i < MAX_TOASTS + 3; i++) o.toast.info(`t${i}`)
    expect(o.state.toasts).toHaveLength(MAX_TOASTS)
    expect(o.state.toasts[0].message).toBe('t3')
  })
  it('validates toast duration and truncates huge messages', () => {
    const o = createOverlay()
    expect(() => o.toast.info('x', { duration: -1 })).toThrow(RangeError)
    expect(() => o.toast.info('x', { duration: NaN })).toThrow(RangeError)
    o.toast.info('y'.repeat(5000))
    expect(o.state.toasts[0].message.length).toBe(500)
  })
})

describe('Teleport', () => {
  it('renders modals into #overlay-root, outside the app tree', async () => {
    const root = document.createElement('div'); root.id = 'overlay-root'; document.body.appendChild(root)
    const o = setup()
    o.openModal(Form, { title: 'Hello' })
    await nextTick()
    expect(root.querySelector('[role=dialog]')?.textContent).toContain('Hello')
    expect(wrapper!.element.parentElement).not.toBe(root)
  })
  it('creates the root itself if the page forgot it', async () => {
    const o = setup()
    o.openModal(Form, { title: 'x' })
    await nextTick()
    expect(q('#overlay-root [role=dialog]')).not.toBeNull()
  })
})

describe('modal behaviour', () => {
  it('renders any component generically with its props, and exposes dialog semantics', async () => {
    const o = setup()
    o.openModal(Form, { title: 'Dynamic' })
    await nextTick()
    const d = q('[role=dialog]')!
    expect(d.getAttribute('aria-modal')).toBe('true')
    expect(d.getAttribute('aria-label')).toBe('Dynamic')
    expect(d.querySelector('h2')?.textContent).toBe('Dynamic')
  })
  it('lets the content close itself via the close event', async () => {
    const o = setup()
    o.openModal(Form)
    await nextTick()
    q('#last')!.click()
    await nextTick()
    expect(o.state.modals).toHaveLength(0)
    expect(q('[role=dialog]')).toBeNull()
  })
  it('closes on backdrop mousedown but not on a mousedown inside the dialog', async () => {
    const o = setup()
    o.openModal(Form)
    await nextTick()
    q('.dialog')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(o.state.modals).toHaveLength(1)
    q('[data-testid=backdrop]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(o.state.modals).toHaveLength(0)
  })
  it('stacks: later modals render above earlier ones', async () => {
    const o = setup()
    o.openModal(Form, { title: 'A' }); o.openModal(Form, { title: 'B' })
    await nextTick()
    const z = [...all('[data-testid=backdrop]')].map((e) => Number(e.style.zIndex))
    expect(z[1]).toBeGreaterThan(z[0])
  })
})

describe('ESC', () => {
  it('closes only the topmost modal per press', async () => {
    const o = setup()
    o.openModal(Form, { title: 'A' }); o.openModal(Form, { title: 'B' }); o.openModal(Form, { title: 'C' })
    await nextTick()
    key('Escape'); await nextTick()
    expect(o.state.modals.map((m) => m.props.title)).toEqual(['A', 'B'])
    key('Escape'); await nextTick()
    expect(o.state.modals.map((m) => m.props.title)).toEqual(['A'])
  })
  it('does nothing (and does not swallow the key) when no modal is open', () => {
    setup()
    expect(key('Escape').defaultPrevented).toBe(false)
  })
  it('removes its document listener on unmount (no leak)', () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    setup()
    const fn = add.mock.calls.find((c) => c[0] === 'keydown')![1]
    wrapper!.unmount(); wrapper = null
    expect(remove).toHaveBeenCalledWith('keydown', fn)
    add.mockRestore(); remove.mockRestore()
  })
  it('a listener left behind would still close modals; after unmount ESC is inert', async () => {
    const o = setup()
    wrapper!.unmount(); wrapper = null
    o.openModal(Form)
    key('Escape')
    expect(o.state.modals).toHaveLength(1)
  })
})

describe('focus management', () => {
  it('moves focus into the modal on open and restores it to the opener on close', async () => {
    const o = setup()
    const opener = document.createElement('button'); document.body.appendChild(opener); opener.focus()
    const id = o.openModal(Form)
    await nextTick()
    expect(q('[role=dialog]')!.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.id).toBe('first')
    o.closeModal(id); await nextTick()
    expect(document.activeElement).toBe(opener)
  })
  it('Tab on the last element wraps to the first; Shift+Tab on the first wraps to the last', async () => {
    const o = setup()
    o.openModal(Form)
    await nextTick()
    q('#last')!.focus()
    expect(key('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('first')
    expect(key('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('last')
  })
  it('lets Tab move naturally in the middle of the dialog', async () => {
    const o = setup()
    const Three = defineComponent({ setup: () => () => h('div', [h('button', { id: 'a' }), h('button', { id: 'b' }), h('button', { id: 'c' })]) })
    o.openModal(Three)
    await nextTick()
    q('#b')!.focus()
    expect(key('Tab').defaultPrevented).toBe(false)
  })
  it('pulls focus back in if it somehow ended up outside the dialog', async () => {
    const o = setup()
    const outside = document.createElement('button'); document.body.appendChild(outside)
    o.openModal(Form)
    await nextTick()
    const dlg = q('[role=dialog]')!
    outside.focus()
    const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true })
    expect(trapTab(e, dlg)).toBe(true)
    expect(document.activeElement?.id).toBe('first')
  })
  it('a dialog with nothing focusable keeps focus on the dialog itself', async () => {
    const o = setup()
    o.openModal(defineComponent({ setup: () => () => h('p', 'static') }))
    await nextTick()
    const dlg = q('[role=dialog]')!
    expect(document.activeElement).toBe(dlg)
    expect(key('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(dlg)
  })
  it('does not throw if the opener was removed before close', async () => {
    const o = setup()
    const opener = document.createElement('button'); document.body.appendChild(opener); opener.focus()
    const id = o.openModal(Form); await nextTick()
    opener.remove()
    expect(() => o.closeModal(id)).not.toThrow()
    await nextTick()
  })
})

describe('toasts', () => {
  it('shows, auto-dismisses after the duration, and uses the right ARIA role', async () => {
    vi.useFakeTimers()
    const o = setup()
    o.toast.success('Saved'); o.toast.error('Boom')
    await nextTick()
    expect([...all('.toast')].map((e) => e.getAttribute('role'))).toEqual(['status', 'alert'])
    vi.advanceTimersByTime(DEFAULT_TOAST_MS - 1); await nextTick()
    expect(o.state.toasts).toHaveLength(2)
    vi.advanceTimersByTime(1); await nextTick()
    expect(o.state.toasts).toHaveLength(0)
  })
  it('hover pauses the timer and resumes with the REMAINING time', async () => {
    vi.useFakeTimers()
    const o = setup()
    o.toast.info('hover me', { duration: 1000 })
    await nextTick()
    const el = q('.toast')!
    vi.advanceTimersByTime(400)
    el.dispatchEvent(new MouseEvent('mouseenter'))
    vi.advanceTimersByTime(10_000); await nextTick()
    expect(o.state.toasts).toHaveLength(1)                      // paused: still here after 10 s
    el.dispatchEvent(new MouseEvent('mouseleave'))
    vi.advanceTimersByTime(599); await nextTick()
    expect(o.state.toasts).toHaveLength(1)
    vi.advanceTimersByTime(1); await nextTick()
    expect(o.state.toasts).toHaveLength(0)                      // 400 + 600 = the original 1000
  })
  it('duration 0 is sticky until dismissed by hand', async () => {
    vi.useFakeTimers()
    const o = setup()
    o.toast.info('stay', { duration: 0 })
    await nextTick()
    vi.advanceTimersByTime(60_000); await nextTick()
    expect(o.state.toasts).toHaveLength(1)
    q('.toast button')!.click(); await nextTick()
    expect(o.state.toasts).toHaveLength(0)
  })
  it('renders messages as text, never as HTML', async () => {
    const o = setup()
    o.toast.info('<img src=x onerror=alert(1)>', { duration: 0 })
    await nextTick()
    expect(q('.toast img')).toBeNull()
    expect(q('.toast .msg')!.textContent).toBe('<img src=x onerror=alert(1)>')
  })
  it('clears its timer when removed early (no callback after unmount)', async () => {
    vi.useFakeTimers()
    const o = setup()
    const id = o.toast.info('x', { duration: 1000 })
    await nextTick()
    o.toast.close(id); await nextTick()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('modal and toast coexist: ESC closes the modal, not the toast', async () => {
    const o = setup()
    o.openModal(Form); o.toast.info('t', { duration: 0 })
    await nextTick()
    key('Escape'); await nextTick()
    expect(o.state.modals).toHaveLength(0)
    expect(o.state.toasts).toHaveLength(1)
  })
})
