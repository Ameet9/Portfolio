import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeWindow, scrollTopForIndex } from './lib/windowing'
import { Row, VirtualList } from './components/VirtualList'
import { makeItems } from './components/App'

const base = { viewportHeight: 600, rowHeight: 40, count: 50000, overscan: 5 }

describe('computeWindow', () => {
  it('at the top renders the visible rows plus overscan below only', () => {
    expect(computeWindow({ ...base, scrollTop: 0 })).toEqual({ start: 0, end: 20, totalHeight: 2_000_000 })   // 15 visible + 5 overscan
  })
  it('mid-list: start/end follow scrollTop', () => {
    expect(computeWindow({ ...base, scrollTop: 4000 })).toEqual({ start: 95, end: 120, totalHeight: 2_000_000 })
  })
  it('a partially scrolled row is included (top and bottom edges)', () => {
    const w = computeWindow({ ...base, overscan: 0, scrollTop: 20 })               // row 0 half hidden, row 15 half visible
    expect([w.start, w.end]).toEqual([0, 16])
  })
  it('clamps at the bottom and ignores overscroll values', () => {
    const w = computeWindow({ ...base, scrollTop: 2_000_000 - 600 })
    expect(w.end).toBe(50000)
    expect(computeWindow({ ...base, scrollTop: 9e9 })).toEqual({ start: 49980, end: 50000, totalHeight: 2_000_000 })   // overscroll shows the LAST rows, not an empty list
    expect(computeWindow({ ...base, scrollTop: -500 }).start).toBe(0)
  })
  it('empty list, tiny list and zero viewport', () => {
    expect(computeWindow({ ...base, count: 0, scrollTop: 0 })).toEqual({ start: 0, end: 0, totalHeight: 0 })
    expect(computeWindow({ ...base, count: 3, scrollTop: 0 })).toEqual({ start: 0, end: 3, totalHeight: 120 })
    expect(computeWindow({ ...base, viewportHeight: 0, scrollTop: 0 }).end).toBe(0)
  })
  it('the number of rows is bounded by the viewport, not by the dataset', () => {
    for (const count of [100, 50_000, 5_000_000]) {
      const w = computeWindow({ ...base, count, scrollTop: Math.floor(count * 40 / 3) })
      expect(w.end - w.start).toBeLessThanOrEqual(15 + 1 + 10)
    }
  })
  it('every row in the viewport is covered for ANY scrollTop (property)', () => {
    for (let top = 0; top <= 2_000_000 - 600; top += 997) {
      const w = computeWindow({ ...base, overscan: 0, scrollTop: top })
      const firstVisible = Math.floor(top / 40), lastVisible = Math.ceil((top + 600) / 40) - 1
      expect(w.start).toBeLessThanOrEqual(firstVisible); expect(w.end).toBeGreaterThan(lastVisible)
    }
  })
  it('rejects bad input', () => {
    expect(() => computeWindow({ ...base, rowHeight: 0, scrollTop: 0 })).toThrow()
    expect(() => computeWindow({ ...base, rowHeight: NaN, scrollTop: 0 })).toThrow()
    expect(() => computeWindow({ ...base, count: -1, scrollTop: 0 })).toThrow()
    expect(() => computeWindow({ ...base, count: 1.5, scrollTop: 0 })).toThrow()
  })
  it('scrollTopForIndex clamps', () => {
    expect(scrollTopForIndex(100, 40, 50000, 600)).toBe(4000)
    expect(scrollTopForIndex(49999, 40, 50000, 600)).toBe(2_000_000 - 600)
    expect(scrollTopForIndex(-3, 40, 10, 600)).toBe(0)
  })
})

describe('VirtualList', () => {
  const items = makeItems(50000)
  let rafQueue: FrameRequestCallback[] = []
  beforeEach(() => {
    rafQueue = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { rafQueue.push(cb); return rafQueue.length })
    vi.stubGlobal('cancelAnimationFrame', () => {})
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })
  const frame = () => act(() => { const q = rafQueue; rafQueue = []; q.forEach((cb) => cb(0)) })
  const mount = (onRender?: (i: { start: number; end: number }) => void) =>
    render(<VirtualList items={items} rowHeight={40} height={600} overscan={5} renderRow={(it) => <Row id={it.id} name={it.name} />} onRender={onRender} />)

  it('mounts ~20 rows for 50,000 items and sets the full scroll height', () => {
    mount()
    expect(screen.getAllByRole('listitem').length).toBe(20)
    expect((screen.getByTestId('viewport').firstChild as HTMLElement).style.height).toBe('2000000px')
    expect(screen.getByRole('list').getAttribute('aria-rowcount')).toBe('50000')
  })
  it('rows are positioned absolutely at index * rowHeight', () => {
    mount()
    const r = screen.getAllByRole('listitem')[7] as HTMLElement
    expect(r.dataset.index).toBe('7'); expect(r.style.top).toBe('280px')
  })
  it('scrolling renders the new window and unmounts the old rows', () => {
    mount()
    const vp = screen.getByTestId('viewport')
    vp.scrollTop = 4000; fireEvent.scroll(vp); frame()
    const idx = screen.getAllByRole('listitem').map((e) => Number((e as HTMLElement).dataset.index))
    expect(Math.min(...idx)).toBe(95); expect(Math.max(...idx)).toBe(119); expect(idx.length).toBe(25)
    expect(screen.queryByText('#0 Item 0')).toBeNull(); expect(screen.getByText('#100 Item 100')).toBeTruthy()
  })
  it('a storm of scroll events costs at most one render per animation frame', () => {
    const renders = vi.fn(); mount(renders)
    const vp = screen.getByTestId('viewport'); const before = renders.mock.calls.length
    for (let i = 1; i <= 200; i++) { vp.scrollTop = i * 13; fireEvent.scroll(vp) }
    expect(rafQueue.length).toBe(1)                                   // 200 events, ONE scheduled frame
    frame()
    expect(renders.mock.calls.length - before).toBe(1)
    expect((screen.getAllByRole('listitem')[0] as HTMLElement).dataset.index).toBe(String(Math.max(0, Math.floor(200 * 13 / 40) - 5)))   // newest value won
  })
  it('unmounting cancels a pending frame without errors', () => {
    const cancel = vi.fn(); vi.stubGlobal('cancelAnimationFrame', cancel)
    const { unmount } = mount(); const vp = screen.getByTestId('viewport')
    fireEvent.scroll(vp); unmount()
    expect(cancel).toHaveBeenCalled()
  })
  it('renders hostile text as text', () => {
    render(<VirtualList items={[{ id: 1, name: '<img src=x onerror=alert(1)>' }]} rowHeight={40} height={100} renderRow={(it) => <Row id={it.id} name={it.name} />} />)
    expect(document.querySelector('img')).toBeNull()
    expect(screen.getByText(/<img src=x/)).toBeTruthy()
  })
  it('handles an empty list', () => {
    render(<VirtualList items={[]} rowHeight={40} height={100} renderRow={() => null} />)
    expect(screen.queryAllByRole('listitem').length).toBe(0)
  })
})
