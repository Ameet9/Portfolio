import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import Dashboard from './components/Dashboard.vue'
import WidgetFrame from './components/WidgetFrame.vue'
import { DEFAULTS, parseOptions, setOptions } from './lib/options'
import { lazyWidget } from './lib/lazyWidget'

const fast = (over: Partial<Record<'revenue' | 'orders' | 'stats', number>> = {}, fail: string[] = []) =>
  setOptions({ delays: { revenue: 40, orders: 150, stats: 400, ...over }, fail: new Set(fail) as never })

beforeEach(() => fast())
afterEach(() => setOptions(null))

const frame = (w: ReturnType<typeof mount>, label: string) => w.find(`section[aria-label="${label}"]`)
const loading = (w: ReturnType<typeof mount>, label: string) => frame(w, label).find('[role=status]').exists()

describe('parseOptions', () => {
  it('uses defaults, parses delays and failures, ignores junk', () => {
    expect(parseOptions('').delays).toEqual(DEFAULTS)
    const o = parseOptions('?revenue=10&orders=abc&stats=-5&fail=orders,bogus, stats')
    expect(o.delays).toEqual({ revenue: 10, orders: DEFAULTS.orders, stats: DEFAULTS.stats })
    expect([...o.fail].sort()).toEqual(['orders', 'stats'])
  })
  it('caps absurd delays', () => expect(parseOptions('?stats=99999').delays.stats).toBe(30000))
})

describe('lazyWidget retry', () => {
  it('retries a failing loader, then succeeds', async () => {
    let calls = 0
    const comp = defineComponent({ render: () => h('p', 'ok') })
    const W = lazyWidget(() => (++calls < 3 ? Promise.reject(new Error('chunk 404')) : Promise.resolve(comp)), { backoffMs: 5 })
    const w = mount(defineComponent({ components: { W }, template: '<Suspense><W/></Suspense>' }))
    await vi.waitFor(() => expect(w.text()).toContain('ok'))
    expect(calls).toBe(3)
  })
  it('gives up after the retry budget and surfaces the error to the boundary', async () => {
    let calls = 0
    const W = lazyWidget(() => { calls++; return Promise.reject(new Error('chunk 404')) }, { retries: 2, backoffMs: 1 })
    const w = mount(WidgetFrame, { props: { title: 'Broken', component: W } })
    await vi.waitFor(() => expect(w.find('[role=alert]').exists()).toBe(true))
    expect(calls).toBe(3)                                    // 1 try + 2 retries
    expect(w.text()).toContain('chunk 404')
  })
})

describe('per-widget Suspense', () => {
  it('shows a fallback in every panel at first, and each panel resolves on its own schedule', async () => {
    const w = mount(Dashboard)
    await flushPromises()
    for (const t of ['Revenue', 'Recent orders', 'Key stats']) expect(loading(w, t)).toBe(true)

    await vi.waitFor(() => expect(frame(w, 'Revenue').find('svg').exists()).toBe(true))
    // the fastest panel is done while the slower ones are STILL loading: one slow widget does not block the others
    expect(loading(w, 'Revenue')).toBe(false)
    expect(loading(w, 'Key stats')).toBe(true)

    await vi.waitFor(() => expect(frame(w, 'Recent orders').find('table').exists()).toBe(true))
    expect(loading(w, 'Key stats')).toBe(true)

    await vi.waitFor(() => expect(frame(w, 'Key stats').find('dl').exists()).toBe(true))
    w.unmount()
  })

  it('a slow widget never delays the fast one (revenue stays at 40 ms while stats takes 600 ms)', async () => {
    fast({ revenue: 20, stats: 600 })
    const w = mount(Dashboard)
    const t0 = performance.now()
    await vi.waitFor(() => expect(frame(w, 'Revenue').find('svg').exists()).toBe(true))
    expect(performance.now() - t0).toBeLessThan(400)
    w.unmount()
  })
})

describe('error boundary', () => {
  it('one failing widget shows its own error; the others render normally', async () => {
    fast({}, ['orders'])
    const w = mount(Dashboard)
    await vi.waitFor(() => expect(frame(w, 'Recent orders').find('[role=alert]').exists()).toBe(true))
    expect(frame(w, 'Recent orders').text()).toContain('orders API returned 503')
    await vi.waitFor(() => expect(frame(w, 'Key stats').find('dl').exists()).toBe(true))
    expect(frame(w, 'Revenue').find('svg').exists()).toBe(true)
    expect(w.findAll('[role=alert]')).toHaveLength(1)
    w.unmount()
  })

  it('Retry re-runs the widget and recovers once the backend is healthy', async () => {
    fast({}, ['orders'])
    const w = mount(Dashboard)
    await vi.waitFor(() => expect(frame(w, 'Recent orders').find('[role=alert]').exists()).toBe(true))
    fast()                                                    // backend fixed
    await frame(w, 'Recent orders').find('button').trigger('click')
    expect(loading(w, 'Recent orders')).toBe(true)            // back to the skeleton, not a blank
    await vi.waitFor(() => expect(frame(w, 'Recent orders').find('table').exists()).toBe(true))
    expect(w.find('[role=alert]').exists()).toBe(false)
    w.unmount()
  })

  it('a failure is contained: it does not bubble past the widget frame', async () => {
    fast({}, ['revenue', 'orders', 'stats'])
    const errors: unknown[] = []
    const w = mount(Dashboard, { global: { config: { errorHandler: (e: unknown) => errors.push(e) } } })
    await vi.waitFor(() => expect(w.findAll('[role=alert]')).toHaveLength(3))
    expect(errors).toHaveLength(0)                            // nothing reached the app-level handler
    w.unmount()
  })
})
