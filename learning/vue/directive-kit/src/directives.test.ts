import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { DirectiveKit, can, setPermissions, vClickOutside, vPermission, vTooltip } from './directives'

const mounted: VueWrapper[] = []
function mnt(c: Parameters<typeof mount>[0], opts: Record<string, unknown> = {}) {
  const w = mount(c as never, { attachTo: document.body, ...opts }) as VueWrapper
  mounted.push(w)
  return w
}
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  setPermissions([])
  document.body.innerHTML = ''
})
const tick = () => new Promise((r) => setTimeout(r, 5))                  // lets click-outside arm itself (setTimeout 0)
const down = (target: Element | Document) => target.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }))

// ---------------------------------------------------------------- v-click-outside
describe('v-click-outside', () => {
  const Box = (handlerRef: { fn: (e: Event) => void }) => defineComponent({
    directives: { clickOutside: vClickOutside },
    template: `<div><div id="box" v-click-outside="fn"><span id="inner">in</span></div><button id="other">out</button></div>`,
    setup: () => ({ fn: (e: Event) => handlerRef.fn(e) }),
  })

  it('calls the handler for pointerdown outside, not inside, not on a descendant', async () => {
    const fn = vi.fn()
    mnt(Box({ fn }), {})
    await tick()
    down(document.getElementById('inner')!); down(document.getElementById('box')!)
    expect(fn).not.toHaveBeenCalled()
    down(document.getElementById('other')!)
    expect(fn).toHaveBeenCalledTimes(1)
    down(document.body); down(document)
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('a popup mounted by the opening gesture is not closed by it (defensive: with pointerdown + capture this holds even without the arming delay, so no test can tell the two apart)', async () => {
    const fn = vi.fn()
    const Pop = defineComponent({
      directives: { clickOutside: vClickOutside },
      template: `<div><button id="opener" @click="open = true">open</button><p v-if="open" id="pop" v-click-outside="fn">pop</p></div>`,
      setup: () => ({ open: ref(false), fn }),
    })
    const w = mnt(Pop)
    await tick()
    const opener = document.getElementById('opener')!
    opener.addEventListener('pointerdown', () => (w.vm as unknown as { open: boolean }).open = true)
    down(opener)                                         // the "opening" gesture: popup mounts during this event
    await nextTick()
    expect(document.getElementById('pop')).not.toBeNull()
    expect(fn).not.toHaveBeenCalled()
    await tick()
    down(opener)                                         // a LATER click outside does close it
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('still sees outside clicks when the app stops propagation (capture phase)', async () => {
    const fn = vi.fn()
    mnt(Box({ fn }))
    await tick()
    const other = document.getElementById('other')!
    other.addEventListener('pointerdown', (e) => e.stopPropagation())
    down(other)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('a click on a node that was removed by another handler still counts as INSIDE', async () => {
    const fn = vi.fn()
    mnt(Box({ fn }))
    await tick()
    const inner = document.getElementById('inner')!
    window.addEventListener('pointerdown', () => inner.remove(), { capture: true, once: true })   // window capture runs BEFORE our document capture listener
    down(inner)
    expect(fn).not.toHaveBeenCalled()
  })

  it('uses the latest handler after a re-render and survives a non-function value', async () => {
    const calls: string[] = []
    const which = ref<unknown>(() => calls.push('a'))
    const C = defineComponent({
      directives: { clickOutside: vClickOutside },
      template: `<div><div id="box" v-click-outside="which">x</div><i id="o">o</i></div>`,
      setup: () => ({ which }),
    })
    mnt(C)
    await tick()
    down(document.getElementById('o')!)
    which.value = () => calls.push('b')
    await nextTick()
    down(document.getElementById('o')!)
    which.value = 'not a function'
    await nextTick()
    expect(() => down(document.getElementById('o')!)).not.toThrow()
    expect(calls).toEqual(['a', 'b'])
  })

  it('removes its listener on unmount, and also when unmounted before it armed', async () => {
    const fn = vi.fn()
    const w = mnt(Box({ fn }))
    await tick()
    w.unmount()
    mounted.pop()
    down(document.body)
    expect(fn).not.toHaveBeenCalled()
    const w2 = mnt(Box({ fn }))
    w2.unmount()                                          // before the setTimeout(0) fired
    mounted.pop()
    await tick()
    down(document.body)
    expect(fn).not.toHaveBeenCalled()
  })

  it('two instances are independent', async () => {
    const a = vi.fn(), b = vi.fn()
    const C = defineComponent({
      directives: { clickOutside: vClickOutside },
      template: `<div><div id="A" v-click-outside="a">A</div><div id="B" v-click-outside="b">B</div></div>`,
      setup: () => ({ a, b }),
    })
    mnt(C)
    await tick()
    down(document.getElementById('A')!)
    expect(a).not.toHaveBeenCalled(); expect(b).toHaveBeenCalledTimes(1)
  })
})

// ---------------------------------------------------------------- v-tooltip
describe('v-tooltip', () => {
  const T = (text: unknown, mod = '') => defineComponent({
    directives: { tooltip: vTooltip },
    template: mod ? `<button id="b" v-tooltip.${mod}="text">hi</button>` : `<button id="b" v-tooltip="text">hi</button>`,
    setup: () => ({ text }),
  })
  const tips = () => Array.from(document.querySelectorAll('[role=tooltip]'))
  const btn = () => document.getElementById('b')!

  it('shows on mouseenter and on focus, hides on leave/blur/Escape', () => {
    mnt(T('Hello'))
    btn().dispatchEvent(new Event('mouseenter'))
    expect(tips().map((t) => t.textContent)).toEqual(['Hello'])
    btn().dispatchEvent(new Event('mouseleave'))
    expect(tips()).toHaveLength(0)
    btn().dispatchEvent(new Event('focus'))
    expect(tips()).toHaveLength(1)
    btn().dispatchEvent(new Event('blur'))
    expect(tips()).toHaveLength(0)
    btn().dispatchEvent(new Event('focus'))
    btn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(tips()).toHaveLength(0)
  })

  it('never stacks duplicates on repeated enter events', () => {
    mnt(T('x'))
    for (let i = 0; i < 5; i++) btn().dispatchEvent(new Event('mouseenter'))
    expect(tips()).toHaveLength(1)
  })

  it('wires aria-describedby to the tooltip id and removes it on hide', () => {
    mnt(T('Hello'))
    btn().dispatchEvent(new Event('focus'))
    const id = btn().getAttribute('aria-describedby')!
    expect(id).toBeTruthy()
    expect(document.getElementById(id)!.getAttribute('role')).toBe('tooltip')
    btn().dispatchEvent(new Event('blur'))
    expect(btn().hasAttribute('aria-describedby')).toBe(false)
  })

  it('renders text, never HTML', () => {
    mnt(T('<img src=x onerror=alert(1)><b>b</b>'))
    btn().dispatchEvent(new Event('mouseenter'))
    expect(tips()[0].textContent).toBe('<img src=x onerror=alert(1)><b>b</b>')
    expect(document.querySelector('[role=tooltip] img, [role=tooltip] b')).toBeNull()
  })

  it('does not show for empty/null/undefined text', () => {
    for (const v of ['', null, undefined]) {
      const w = mnt(T(v))
      btn().dispatchEvent(new Event('mouseenter'))
      expect(tips()).toHaveLength(0)
      w.unmount(); mounted.pop()
    }
  })

  it('updates live while open and hides if the text becomes empty', async () => {
    const text = ref('one')
    const C = defineComponent({ directives: { tooltip: vTooltip }, template: `<button id="b" v-tooltip="text">hi</button>`, setup: () => ({ text }) })
    mnt(C)
    btn().dispatchEvent(new Event('mouseenter'))
    text.value = 'two'
    await nextTick()
    expect(tips().map((t) => t.textContent)).toEqual(['two'])
    text.value = ''
    await nextTick()
    expect(tips()).toHaveLength(0)
  })

  it('is removed from the document when the host unmounts while visible (no orphan bubbles)', () => {
    const w = mnt(T('bye'))
    btn().dispatchEvent(new Event('mouseenter'))
    expect(tips()).toHaveLength(1)
    w.unmount(); mounted.pop()
    expect(tips()).toHaveLength(0)
  })

  it('places above by default and below with .bottom', () => {
    mnt(T('a'))
    btn().dispatchEvent(new Event('mouseenter'))
    expect((tips()[0] as HTMLElement).style.transform).toContain('-100%')
    btn().dispatchEvent(new Event('mouseleave'))
    mounted.pop()!.unmount()
    mnt(T('a', 'bottom'))
    btn().dispatchEvent(new Event('mouseenter'))
    expect((tips()[0] as HTMLElement).style.transform).not.toContain('-100%')
  })

  it('gives each tooltip a unique id', () => {
    const C = defineComponent({ directives: { tooltip: vTooltip }, template: `<div><i id="i1" v-tooltip="'1'">1</i><i id="i2" v-tooltip="'2'">2</i></div>` })
    mnt(C)
    document.getElementById('i1')!.dispatchEvent(new Event('mouseenter'))
    document.getElementById('i2')!.dispatchEvent(new Event('mouseenter'))
    const ids = tips().map((t) => t.id)
    expect(new Set(ids).size).toBe(2)
  })
})

// ---------------------------------------------------------------- v-permission
describe('v-permission', () => {
  const P = (req: unknown) => defineComponent({
    directives: { permission: vPermission },
    template: `<div id="host"><button id="b" v-permission="req" style="color: red">secret</button><span id="after">after</span></div>`,
    setup: () => ({ req }),
  })
  const b = () => document.getElementById('b') as HTMLButtonElement
  const concealed = () => b().hidden && b().hasAttribute('inert') && b().style.display === 'none' && b().getAttribute('aria-hidden') === 'true'

  it('hides AND disables interaction without permission; siblings untouched', () => {
    mnt(P('admin'))
    expect(concealed()).toBe(true)
    expect(getComputedStyle(b()).display).toBe('none')
    expect(document.getElementById('after')!.hidden).toBe(false)
  })

  it('a concealed button cannot be activated by a click', () => {
    const fn = vi.fn()
    const C = defineComponent({ directives: { permission: vPermission }, template: `<button id="b" v-permission="'admin'" @click="fn">x</button>`, setup: () => ({ fn }) })
    mnt(C)
    expect(b().hasAttribute('inert')).toBe(true)                        // real browsers drop clicks/focus on inert elements (jsdom does not enforce it, so we assert the flag)
  })

  it('keeps the element visible with the permission; array means ANY of; empty array grants nothing', () => {
    setPermissions(['editor'])
    mnt(P(['admin', 'editor']))
    expect(b().hidden).toBe(false)
    mounted.pop()!.unmount()
    mnt(P([]))
    expect(concealed()).toBe(true)
  })

  it('reacts when permissions change (login, logout, role switch) and restores the previous inline style', async () => {
    mnt(P('admin'))
    expect(concealed()).toBe(true)
    setPermissions(['admin'])
    await nextTick()
    expect(b().hidden).toBe(false); expect(b().hasAttribute('inert')).toBe(false)
    expect(b().style.display).toBe(''); expect(b().style.color).toBe('red'); expect(b().hasAttribute('aria-hidden')).toBe(false)
    setPermissions([])
    await nextTick()
    expect(concealed()).toBe(true)
    setPermissions(['admin'])
    expect(b().hidden).toBe(false)
  })

  it('restores an element that was already hidden / had aria-hidden before the directive touched it', () => {
    const C = defineComponent({ directives: { permission: vPermission }, template: `<p id="b" hidden aria-hidden="false" style="display: inline" v-permission="'x'">t</p>`})
    mnt(C)
    setPermissions(['x'])
    expect(b().hidden).toBe(true); expect(b().getAttribute('aria-hidden')).toBe('false'); expect(b().style.display).toBe('inline')
  })

  it('reacts when the required permission itself changes', async () => {
    setPermissions(['edit'])
    const req = ref('admin')
    const C = defineComponent({ directives: { permission: vPermission }, template: `<div><button id="b" v-permission="req">x</button></div>`, setup: () => ({ req }) })
    mnt(C)
    expect(b().hidden).toBe(true)
    req.value = 'edit'
    await nextTick()
    expect(b().hidden).toBe(false)
  })

  it('works with v-if toggling while concealed (the crash my first, DOM-removing version had)', async () => {
    const show = ref(true)
    const C = defineComponent({ directives: { permission: vPermission }, template: `<div id="host"><button v-if="show" id="b" v-permission="'admin'">x</button><i v-else id="alt">alt</i></div>`, setup: () => ({ show }) })
    mnt(C)
    show.value = false
    await nextTick()
    expect(document.getElementById('alt')).not.toBeNull()
    expect(document.getElementById('b')).toBeNull()
    show.value = true
    await nextTick()
    expect(b().hidden).toBe(true)
  })

  it('works inside v-for lists with changing rows', async () => {
    setPermissions(['x'])
    const rows = ref([{ id: 1, need: 'x' }, { id: 2, need: 'y' }, { id: 3, need: 'x' }])
    const C = defineComponent({
      directives: { permission: vPermission },
      template: `<ul><li v-for="r in rows" :key="r.id" :id="'r'+r.id" v-permission="r.need">{{ r.id }}</li></ul>`,
      setup: () => ({ rows }),
    })
    mnt(C)
    const visible = () => Array.from(document.querySelectorAll('li')).filter((l) => !l.hidden).map((l) => l.id)
    expect(visible()).toEqual(['r1', 'r3'])
    setPermissions(['y'])
    expect(visible()).toEqual(['r2'])
    rows.value = rows.value.slice(1)
    await nextTick()
    expect(Array.from(document.querySelectorAll('li')).map((l) => l.id)).toEqual(['r2', 'r3'])
  })

  it('does not swallow clicks on a permitted element', () => {
    setPermissions(['admin'])
    const fn = vi.fn()
    const C = defineComponent({ directives: { permission: vPermission }, template: `<button id="b" v-permission="'admin'" @click="fn">x</button>`, setup: () => ({ fn }) })
    mnt(C)
    b().click()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('can() helper semantics', () => {
    setPermissions(['a', 'b'])
    expect(can('a')).toBe(true)
    expect(can('c')).toBe(false)
    expect(can(['c', 'b'])).toBe(true)
    expect(can([])).toBe(false)
  })
})

describe('plugin install', () => {
  it('registers all three directives globally', () => {
    const C = defineComponent({ template: `<div v-click-outside="() => 0" v-tooltip="'t'" v-permission="'x'">hi</div>` })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const w = mount(C as never, { attachTo: document.body, global: { plugins: [DirectiveKit] } }) as VueWrapper
    mounted.push(w)
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('Failed to resolve directive'))).toHaveLength(0)
    warn.mockRestore()
  })
})
