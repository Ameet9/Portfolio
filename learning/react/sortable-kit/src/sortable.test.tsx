import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { dragReducer, dropIndex, move } from './lib/reorder'
import { SortableList, type Item } from './SortableList'

afterEach(cleanup)

// jsdom has no PointerEvent: without this, fireEvent.pointer* drops button/clientY/pointerId.
if (typeof window.PointerEvent === 'undefined') {
  class PE extends MouseEvent {
    pointerId: number
    constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 0 }
  }
  ;(window as unknown as { PointerEvent: unknown }).PointerEvent = PE
}

describe('move', () => {
  it('moves forward', () => expect(move([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]))
  it('moves backward', () => expect(move([1, 2, 3, 4], 3, 1)).toEqual([1, 4, 2, 3]))
  it('same index is a no-op copy', () => { const a = [1, 2]; const b = move(a, 1, 1); expect(b).toEqual(a); expect(b).not.toBe(a) })
  it('does not mutate input', () => { const a = [1, 2, 3]; move(a, 0, 2); expect(a).toEqual([1, 2, 3]) })
  it.each([[-1, 0], [0, 3], [3, 0], [0, -1], [1.5, 0]])('rejects out of range %i -> %i', (f, t) => expect(() => move([1, 2, 3], f, t)).toThrow(RangeError))
  it('preserves duplicates', () => expect(move(['a', 'a', 'b'], 2, 0)).toEqual(['b', 'a', 'a']))
})

describe('dropIndex', () => {
  const mids = [10, 30, 50]
  it('above all', () => expect(dropIndex(0, mids)).toBe(0))
  it('between', () => expect(dropIndex(35, mids)).toBe(2))
  it('below all', () => expect(dropIndex(99, mids)).toBe(3))
  it('exactly on a midpoint stays before it', () => expect(dropIndex(30, mids)).toBe(1))
  it('empty others', () => expect(dropIndex(5, [])).toBe(0))
})

describe('dragReducer', () => {
  const lifted = dragReducer({ mode: 'idle' }, { type: 'lift', id: 'b', index: 1 })
  it('lift', () => expect(lifted).toEqual({ mode: 'dragging', id: 'b', from: 1, over: 1 }))
  it('over clamps high and low', () => {
    expect(dragReducer(lifted, { type: 'over', index: 99, length: 4 })).toMatchObject({ over: 3 })
    expect(dragReducer(lifted, { type: 'over', index: -5, length: 4 })).toMatchObject({ over: 0 })
  })
  it('nudge clamps at ends', () => {
    expect(dragReducer({ ...(lifted as object), over: 0 } as never, { type: 'nudge', delta: -1, length: 3 })).toMatchObject({ over: 0 })
    expect(dragReducer({ ...(lifted as object), over: 2 } as never, { type: 'nudge', delta: 1, length: 3 })).toMatchObject({ over: 2 })
    expect(dragReducer(lifted, { type: 'nudge', delta: 1, length: 3 })).toMatchObject({ over: 2 })
  })
  it('over / nudge while idle are ignored', () => {
    const idle = { mode: 'idle' } as const
    expect(dragReducer(idle, { type: 'over', index: 1, length: 3 })).toBe(idle)
    expect(dragReducer(idle, { type: 'nudge', delta: 1, length: 3 })).toBe(idle)
  })
  it('drop and cancel go idle', () => {
    expect(dragReducer(lifted, { type: 'drop' })).toEqual({ mode: 'idle' })
    expect(dragReducer(lifted, { type: 'cancel' })).toEqual({ mode: 'idle' })
  })
})

const base: Item[] = ['a', 'b', 'c', 'd'].map((x) => ({ id: x, label: x.toUpperCase() }))
function Harness({ spy }: { spy?: (ids: string[]) => void }) {
  const [items, set] = useState(base)
  return <SortableList items={items} onChange={(n) => { set(n); spy?.(n.map((i) => i.id)) }} />
}
const order = () => screen.getAllByRole('listitem').map((li) => li.getAttribute('data-testid')!.slice(5))
const key = (id: string, k: string) => fireEvent.keyDown(screen.getByTestId(`item-${id}`), { key: k })

describe('SortableList keyboard', () => {
  it('space lifts, arrows move a live preview, space drops and commits', () => {
    const spy = vi.fn()
    render(<Harness spy={spy} />)
    key('b', ' ')
    expect(screen.getByTestId('item-b').getAttribute('aria-grabbed')).toBe('true')
    key('b', 'ArrowDown'); key('b', 'ArrowDown')
    expect(order()).toEqual(['a', 'c', 'd', 'b'])
    expect(spy).not.toHaveBeenCalled() // nothing committed until drop
    key('b', ' ')
    expect(spy).toHaveBeenCalledWith(['a', 'c', 'd', 'b'])
    expect(screen.getByTestId('live').textContent).toBe('Dropped at position 4 of 4')
  })
  it('escape restores the original order and commits nothing', () => {
    const spy = vi.fn()
    render(<Harness spy={spy} />)
    key('c', ' '); key('c', 'ArrowUp'); key('c', 'ArrowUp')
    expect(order()).toEqual(['c', 'a', 'b', 'd'])
    key('c', 'Escape')
    expect(order()).toEqual(['a', 'b', 'c', 'd']); expect(spy).not.toHaveBeenCalled()
    expect(screen.getByTestId('live').textContent).toBe('Reorder cancelled')
  })
  it('dropping where it started does not call onChange', () => {
    const spy = vi.fn(); render(<Harness spy={spy} />)
    key('a', ' '); key('a', ' ')
    expect(spy).not.toHaveBeenCalled()
  })
  it('space is default-prevented so the page does not scroll', () => {
    render(<Harness />)
    expect(fireEvent.keyDown(screen.getByTestId('item-a'), { key: ' ' })).toBe(false)
  })
  it('live region is polite', () => { render(<Harness />); expect(screen.getByTestId('live').getAttribute('aria-live')).toBe('polite') })
  it('arrows without a lift do nothing', () => { render(<Harness />); key('a', 'ArrowDown'); expect(order()).toEqual(['a', 'b', 'c', 'd']) })
  it('arrow at the edge stays put', () => { render(<Harness />); key('a', ' '); key('a', 'ArrowUp'); expect(order()).toEqual(['a', 'b', 'c', 'd']) })
  it('announces pick-up and position', () => {
    render(<Harness />); key('b', ' ')
    expect(screen.getByTestId('live').textContent).toBe('Picked up B, position 2 of 4')
    key('b', 'ArrowDown'); expect(screen.getByTestId('live').textContent).toBe('Position 3 of 4')
  })
  it('announces the clamped position at the edge, not an impossible one', () => {
    render(<Harness />); key('d', ' '); key('d', 'ArrowDown')
    expect(screen.getByTestId('live').textContent).toBe('Position 4 of 4')
  })
  it('other keys are ignored while dragging', () => { render(<Harness />); key('a', ' '); key('a', 'x'); expect(order()).toEqual(['a', 'b', 'c', 'd']) })
})

describe('SortableList pointer', () => {
  function rects() {
    // jsdom has no layout: fake 40px rows by current DOM position
    const lis = screen.getAllByRole('listitem')
    lis.forEach((li, i) => { li.getBoundingClientRect = () => ({ top: i * 40, height: 40, bottom: i * 40 + 40, left: 0, right: 0, width: 0, x: 0, y: i * 40, toJSON() {} }) })
  }
  const handle = (id: string) => screen.getByTestId(`item-${id}`).querySelector('[data-handle]')!
  it('drag a handle below the last row and release', () => {
    const spy = vi.fn(); render(<Harness spy={spy} />); rects()
    fireEvent.pointerDown(handle('a'), { button: 0, pointerId: 1 })
    fireEvent.pointerMove(screen.getByRole('list'), { clientY: 150 })
    expect(order()).toEqual(['b', 'c', 'd', 'a'])
    fireEvent.pointerUp(screen.getByRole('list'))
    expect(spy).toHaveBeenCalledWith(['b', 'c', 'd', 'a'])
  })
  it('drag up from the bottom', () => {
    const spy = vi.fn(); render(<Harness spy={spy} />); rects()
    fireEvent.pointerDown(handle('d'), { button: 0, pointerId: 1 })
    fireEvent.pointerMove(screen.getByRole('list'), { clientY: 5 })
    fireEvent.pointerUp(screen.getByRole('list'))
    expect(spy).toHaveBeenCalledWith(['d', 'a', 'b', 'c'])
  })
  it('pointer cancel aborts', () => {
    const spy = vi.fn(); render(<Harness spy={spy} />); rects()
    fireEvent.pointerDown(handle('a'), { button: 0, pointerId: 1 })
    fireEvent.pointerMove(screen.getByRole('list'), { clientY: 150 })
    fireEvent.pointerCancel(screen.getByRole('list'))
    expect(order()).toEqual(['a', 'b', 'c', 'd']); expect(spy).not.toHaveBeenCalled()
  })
  it('right-click does not start a drag', () => {
    const spy = vi.fn(); render(<Harness spy={spy} />); rects()
    fireEvent.pointerDown(handle('a'), { button: 2, pointerId: 1 })
    fireEvent.pointerMove(screen.getByRole('list'), { clientY: 150 }); fireEvent.pointerUp(screen.getByRole('list'))
    expect(spy).not.toHaveBeenCalled()
  })
  it('moving the pointer without a lift does nothing', () => {
    render(<Harness />); rects(); fireEvent.pointerMove(screen.getByRole('list'), { clientY: 150 }); expect(order()).toEqual(['a', 'b', 'c', 'd'])
  })
  it('hovering over the lifted row itself keeps it in place (its own midpoint is not a drop target)', () => {
    const spy = vi.fn(); render(<Harness spy={spy} />); rects()
    fireEvent.pointerDown(handle('b'), { button: 0, pointerId: 1 })
    fireEvent.pointerMove(screen.getByRole('list'), { clientY: 70 }) // just below b's own midpoint (60)
    expect(order()).toEqual(['a', 'b', 'c', 'd'])
  })
  it('lifted row is flagged while dragging only', () => {
    render(<Harness />); rects()
    expect(screen.getByTestId('item-a').getAttribute('data-lifted')).toBeNull()
    fireEvent.pointerDown(handle('a'), { button: 0, pointerId: 1 })
    expect(screen.getByTestId('item-a').getAttribute('data-lifted')).toBe('true')
  })
})
