import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import GridView from './components/GridView.vue'
import { axisWindow, cellValue, computeGridWindow } from './lib/viewport'
import { useScrollFrame } from './lib/useScrollFrame'

describe('axisWindow', () => {
  it('top: first visible items + overscan after', () => expect(axisWindow(0, 100, 10, 1000, 2)).toEqual({ start: 0, end: 12, scroll: 0 }))
  it('middle: overscan on both sides', () => expect(axisWindow(500, 100, 10, 1000, 2)).toEqual({ start: 48, end: 62, scroll: 500 }))
  it('partially visible items at both edges are included', () => {
    const w = axisWindow(55, 100, 10, 1000, 0)
    expect(w.start).toBe(5) // item 5 spans 50-60, visible from 55
    expect(w.end).toBe(16) // item 15 spans 150-160, visible until 155 -> exclusive end 16
  })
  it('end of list clamps end to count', () => expect(axisWindow(9900, 100, 10, 1000, 2)).toMatchObject({ end: 1000, scroll: 9900 }))
  it('scroll beyond the scrollable range is clamped (content shrank)', () => expect(axisWindow(99999, 100, 10, 20, 2)).toMatchObject({ scroll: 100, end: 20 }))
  it('negative scroll (elastic overscroll) is 0', () => expect(axisWindow(-50, 100, 10, 1000, 2).scroll).toBe(0))
  it('content smaller than viewport shows everything', () => expect(axisWindow(30, 100, 10, 3, 2)).toEqual({ start: 0, end: 3, scroll: 0 }))
  it('empty axis', () => expect(axisWindow(0, 100, 10, 0, 2)).toMatchObject({ start: 0, end: 0 }))
  it('rejects non-positive size', () => { expect(() => axisWindow(0, 1, 0, 1, 0)).toThrow(); expect(() => axisWindow(0, 1, -5, 1, 0)).toThrow() })
  it('window size never exceeds viewport/size + 1 + 2*overscan', () => {
    for (const s of [0, 1, 17, 333, 9999]) {
      const w = axisWindow(s, 100, 10, 1000, 2)
      expect(w.end - w.start).toBeLessThanOrEqual(10 + 1 + 4)
    }
  })
})

describe('computeGridWindow', () => {
  const base = { viewportWidth: 300, viewportHeight: 200, rowHeight: 20, colWidth: 100, rows: 500, cols: 100, overscan: 1 }
  it('combines both axes and the full scrollable size', () => {
    const w = computeGridWindow({ ...base, scrollTop: 0, scrollLeft: 0 })
    expect(w).toMatchObject({ rowStart: 0, rowEnd: 11, colStart: 0, colEnd: 4, totalHeight: 10000, totalWidth: 10000 })
  })
  it('scrolling is independent per axis', () => {
    const w = computeGridWindow({ ...base, scrollTop: 4000, scrollLeft: 2500 })
    expect(w.rowStart).toBe(199) // floor(4000/20)=200, minus overscan 1
    expect(w.colStart).toBe(24)
    expect(w.rowEnd - w.rowStart).toBeLessThan(15)
  })
  it('the rendered cell count is tiny compared with the grid (50 000 cells)', () => {
    const w = computeGridWindow({ ...base, scrollTop: 3000, scrollLeft: 3000 })
    expect((w.rowEnd - w.rowStart) * (w.colEnd - w.colStart)).toBeLessThan(100)
  })
  it('default overscan is 2', () => expect(computeGridWindow({ ...base, overscan: undefined, scrollTop: 400, scrollLeft: 0 }).rowStart).toBe(18))
  it('clamps both scroll values', () => expect(computeGridWindow({ ...base, rows: 5, cols: 2, scrollTop: 9999, scrollLeft: 9999 })).toMatchObject({ scrollTop: 0, scrollLeft: 0, rowEnd: 5, colEnd: 2 }))
})

describe('useScrollFrame (rAF throttling)', () => {
  function harness() {
    const frames: FrameRequestCallback[] = []
    const raf = vi.fn((cb: FrameRequestCallback) => frames.push(cb))
    const caf = vi.fn()
    let api!: ReturnType<typeof useScrollFrame>
    const C = defineComponent({ setup() { api = useScrollFrame(raf as never, caf); return () => h('div') } })
    const w = mount(C)
    const el = (t: number, l: number) => ({ currentTarget: { scrollTop: t, scrollLeft: l } }) as unknown as Event
    const flush = () => { const f = frames.splice(0); f.forEach((cb) => cb(0)) }
    return { api, raf, caf, el, flush, w }
  }
  it('many scroll events inside one frame produce ONE state update with the latest position', () => {
    const { api, raf, el, flush } = harness()
    for (let i = 1; i <= 50; i++) api.onScroll(el(i * 10, i))
    expect(raf).toHaveBeenCalledTimes(1)
    expect(api.top.value).toBe(0)
    flush()
    expect(api.updates).toBe(1)
    expect([api.top.value, api.left.value]).toEqual([500, 50])
  })
  it('a new event after the frame schedules a new frame', () => {
    const { api, raf, el, flush } = harness()
    api.onScroll(el(10, 0)); flush(); api.onScroll(el(20, 0)); flush()
    expect(raf).toHaveBeenCalledTimes(2); expect(api.top.value).toBe(20)
  })
  it('unmount cancels a pending frame', () => {
    const { api, caf, el, w } = harness()
    api.onScroll(el(10, 0)); w.unmount()
    expect(caf).toHaveBeenCalledTimes(1)
  })
  it('unmount with nothing pending cancels nothing', () => {
    const { caf, w } = harness(); w.unmount(); expect(caf).not.toHaveBeenCalled()
  })
})

describe('GridView component', () => {
  const frames: FrameRequestCallback[] = []
  afterEach(() => { vi.unstubAllGlobals(); frames.length = 0 })
  function mountGrid(props: Record<string, unknown> = {}) {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    return mount(GridView, { props: { rows: 500, cols: 100, ...props } })
  }
  const scrollTo = async (w: ReturnType<typeof mountGrid>, top: number, left: number) => {
    const body = w.get('[data-testid=body]').element as HTMLElement
    body.scrollTop = top; body.scrollLeft = left
    await w.get('[data-testid=body]').trigger('scroll')
    frames.splice(0).forEach((cb) => cb(0))
    await nextTick()
  }

  it('renders a few dozen cells for 50 000, with the spacer at full size', () => {
    const w = mountGrid()
    const n = w.findAll('[data-cell]').length
    expect(n).toBeGreaterThan(20); expect(n).toBeLessThan(150)
    const spacer = w.get('.spacer').element as HTMLElement
    expect(spacer.style.width).toBe('9000px'); expect(spacer.style.height).toBe('14000px')
  })
  it('cells carry their REAL row/col in transform and aria, not their array position', async () => {
    const w = mountGrid()
    await scrollTo(w, 28 * 300, 90 * 40)
    const cell = w.findAll('[data-cell]').find((c) => c.text() === cellValue(300, 40))!
    expect(cell.attributes('style')).toContain(`translate(${40 * 90}px, ${300 * 28}px)`)
    expect(cell.attributes('aria-rowindex')).toBe('301'); expect(cell.attributes('aria-colindex')).toBe('41')
  })
  it('scrolling replaces the window: far-away cells appear, the origin cell is gone, count stays bounded', async () => {
    const w = mountGrid()
    expect(w.text()).toContain('0:0')
    await scrollTo(w, 28 * 400, 90 * 70)
    const texts = w.findAll('[data-cell]').map((c) => c.text())
    expect(texts).toContain('400:70'); expect(texts).not.toContain('0:0'); expect(texts.length).toBeLessThan(250)
  })
  it('sticky headers stay in step with the body (column labels and row numbers, shifted by the scroll offset)', async () => {
    const w = mountGrid()
    await scrollTo(w, 28 * 100 + 5, 90 * 30 + 7)
    const ch = w.findAll('[data-colhead]'); const rh = w.findAll('[data-rowhead]')
    const col30 = ch.find((h) => h.text() === 'AE')!                    // index 30 -> AE
    expect(col30.attributes('style')).toContain(`translateX(${30 * 90 - (90 * 30 + 7)}px)`)
    const row101 = rh.find((h) => h.text() === '101')!
    expect(row101.attributes('style')).toContain(`translateY(${100 * 28 - (28 * 100 + 5)}px)`)
  })
  it('column labels follow spreadsheet naming (A..Z, AA, AB...)', async () => {
    const w = mountGrid({ cols: 100 })
    const labels = w.findAll('[data-colhead]').map((h) => h.text()); expect(labels.slice(0, 3)).toEqual(['A', 'B', 'C'])
    await scrollTo(w, 0, 90 * 26)
    expect(w.findAll('[data-colhead]').map((h) => h.text())).toContain('AA')
  })
  it('a burst of scroll events inside one frame re-renders once', async () => {
    const w = mountGrid()
    const body = w.get('[data-testid=body]')
    for (let i = 1; i <= 20; i++) { (body.element as HTMLElement).scrollTop = i * 100; await body.trigger('scroll') }
    expect(frames.length).toBe(1)
  })
  it('a small grid renders everything and has no phantom cells', () => {
    const w = mountGrid({ rows: 3, cols: 2 })
    expect(w.findAll('[data-cell]')).toHaveLength(6)
  })
  it('zero rows/cols render nothing and do not throw', () => {
    expect(mountGrid({ rows: 0, cols: 0 }).findAll('[data-cell]')).toHaveLength(0)
  })
  it('exposes ARIA grid dimensions of the FULL grid', () => {
    const g = mountGrid().get('[role=grid]'); expect(g.attributes('aria-rowcount')).toBe('500'); expect(g.attributes('aria-colcount')).toBe('100')
  })
})
