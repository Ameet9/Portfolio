import { describe, expect, it } from 'vitest'
import { DragSession, MIN_HEIGHT, MIN_WIDTH, Widget, clampToContainer, isWidget, keyboardStep, snap, snapWidget } from './layout'

const w = (o: Partial<Widget> = {}): Widget => ({ id: 'a', x: 100, y: 100, width: 200, height: 120, ...o })

describe('snap', () => {
  it('rounds to the nearest grid line', () => {
    expect(snap(29)).toBe(20)
    expect(snap(31)).toBe(40)
    expect(snap(30)).toBe(40) // tie rounds up
    expect(snap(0)).toBe(0)
  })
})

describe('DragSession move', () => {
  it('applies the total delta from the start state', () => {
    const s = new DragSession('move', w(), { x: 10, y: 10 })
    expect(s.update({ x: 60, y: 40 }, 1000)).toMatchObject({ x: 150, y: 130 })
  })
  it('clamps to the container on every side', () => {
    const s = new DragSession('move', w(), { x: 0, y: 0 })
    expect(s.update({ x: -999, y: -999 }, 1000)).toMatchObject({ x: 0, y: 0 })
    expect(s.update({ x: 9999, y: 50 }, 1000)).toMatchObject({ x: 800, y: 150 }) // 1000 - width
  })
  it('is path independent: no drift from intermediate positions', () => {
    const s = new DragSession('move', w(), { x: 0, y: 0 })
    s.update({ x: 500, y: 500 }, 1000)
    s.update({ x: -500, y: -500 }, 1000)
    expect(s.update({ x: 10, y: 10 }, 1000)).toMatchObject({ x: 110, y: 110 })
  })
  it('does not mutate the start widget', () => {
    const start = w()
    new DragSession('move', start, { x: 0, y: 0 }).update({ x: 50, y: 50 }, 1000)
    expect(start).toEqual(w())
  })
})

describe('DragSession resize', () => {
  it('grows and shrinks', () => {
    const s = new DragSession('resize', w(), { x: 0, y: 0 })
    expect(s.update({ x: 40, y: 30 }, 1000)).toMatchObject({ width: 240, height: 150, x: 100, y: 100 })
  })
  it('cannot collapse below the minimum', () => {
    const s = new DragSession('resize', w(), { x: 0, y: 0 })
    expect(s.update({ x: -9999, y: -9999 }, 1000)).toMatchObject({ width: MIN_WIDTH, height: MIN_HEIGHT })
  })
  it('cannot grow past the container edge', () => {
    const s = new DragSession('resize', w(), { x: 0, y: 0 })
    expect(s.update({ x: 9999, y: 0 }, 1000).width).toBe(900) // 1000 - x
  })
})

describe('snapWidget', () => {
  it('snaps all four values to the grid', () => {
    expect(snapWidget(w({ x: 113, y: 87, width: 207, height: 133 }), 1000)).toMatchObject({ x: 120, y: 80, width: 200, height: 140 })
  })
  it('stays inside the container after snapping up', () => {
    const out = snapWidget(w({ x: 790, width: 205 }), 1000)
    expect(out.x + out.width).toBeLessThanOrEqual(1000)
  })
  it('never snaps below minimum size', () => {
    expect(snapWidget(w({ width: 101, height: 81 }), 1000)).toMatchObject({ width: 100, height: 80 })
  })
})

describe('clampToContainer', () => {
  it('pulls overflowing widgets in and leaves fitting ones identical', () => {
    const fits = w({ id: 'fits', x: 0, width: 100 })
    const out = clampToContainer([fits, w({ id: 'over', x: 400, width: 300 })], 500)
    expect(out[0]).toBe(fits) // same reference: no needless reactive churn
    expect(out[1].x + out[1].width).toBeLessThanOrEqual(500)
  })
  it('shrinks a widget wider than the container', () => {
    expect(clampToContainer([w({ x: 0, width: 600 })], 300)[0]).toMatchObject({ x: 0, width: 300 })
  })
  it('ignores a zero-width container (element hidden)', () => {
    const list = [w()]
    expect(clampToContainer(list, 0)).toBe(list)
  })
})

describe('keyboardStep', () => {
  it('moves one grid step per arrow key', () => {
    expect(keyboardStep(w(), 'ArrowRight', false, 1000)).toMatchObject({ x: 120 })
    expect(keyboardStep(w(), 'ArrowUp', false, 1000)).toMatchObject({ y: 80 })
  })
  it('Shift resizes instead', () => {
    expect(keyboardStep(w(), 'ArrowRight', true, 1000)).toMatchObject({ width: 220, x: 100 })
    expect(keyboardStep(w(), 'ArrowDown', true, 1000)).toMatchObject({ height: 140 })
  })
  it('returns null for other keys and respects bounds', () => {
    expect(keyboardStep(w(), 'a', false, 1000)).toBeNull()
    expect(keyboardStep(w({ x: 0 }), 'ArrowLeft', false, 1000)).toMatchObject({ x: 0 })
  })
})

describe('isWidget', () => {
  it('rejects bad shapes and non-finite numbers', () => {
    expect(isWidget(w())).toBe(true)
    expect(isWidget(null)).toBe(false)
    expect(isWidget({ ...w(), x: NaN })).toBe(false)
    expect(isWidget({ ...w(), width: '200' })).toBe(false)
    expect(isWidget({ ...w(), id: 5 })).toBe(false)
  })
})
