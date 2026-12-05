import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_WIDGETS } from './layout'
import { STORAGE_KEY, debounce, loadWidgets, parseWidgets, saveWidgets } from './storage'

describe('debounce', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('collapses a burst into one trailing call with the latest args', () => {
    const fn = vi.fn()
    const d = debounce(fn, 300)
    for (let i = 0; i < 100; i++) d(i) // 100 mousemoves
    vi.advanceTimersByTime(299)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith(99)
  })
  it('restarts the window on each call', () => {
    const fn = vi.fn()
    const d = debounce(fn, 300)
    d(1)
    vi.advanceTimersByTime(200)
    d(2)
    vi.advanceTimersByTime(200)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledWith(2)
  })
  it('flush runs a pending call immediately and only once; cancel drops it', () => {
    const fn = vi.fn()
    const d = debounce(fn, 300)
    d(1)
    d.flush(7)
    d.flush(8) // nothing pending
    vi.advanceTimersByTime(1000)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith(7)
    d(2)
    d.cancel()
    vi.advanceTimersByTime(1000)
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe('parseWidgets', () => {
  it('round-trips a valid layout', () => {
    expect(parseWidgets(JSON.stringify(DEFAULT_WIDGETS))).toEqual(DEFAULT_WIDGETS)
  })
  it('returns null for missing, corrupt or non-array data', () => {
    expect(parseWidgets(null)).toBeNull()
    expect(parseWidgets('{oops')).toBeNull()
    expect(parseWidgets('{"a":1}')).toBeNull()
  })
  it('drops bad items and duplicate ids, clamps hostile sizes', () => {
    const raw = JSON.stringify([
      { id: 'a', x: -50, y: 10, width: 1, height: 1 },
      { id: 'a', x: 0, y: 0, width: 200, height: 200 },
      { id: 'b', x: 'zero', y: 0, width: 200, height: 200 },
      42,
    ])
    expect(parseWidgets(raw)).toEqual([{ id: 'a', x: 0, y: 10, width: 100, height: 80 }])
  })
})

describe('load/save', () => {
  it('falls back to defaults on empty or throwing storage', () => {
    expect(loadWidgets({ getItem: () => null })).toEqual(DEFAULT_WIDGETS)
    expect(loadWidgets({ getItem: () => { throw new Error('blocked') } })).toEqual(DEFAULT_WIDGETS)
  })
  it('defaults are a copy, not the shared constant', () => {
    expect(loadWidgets({ getItem: () => null })).not.toBe(DEFAULT_WIDGETS)
  })
  it('saves under the versioned key and swallows quota errors', () => {
    const setItem = vi.fn()
    saveWidgets(DEFAULT_WIDGETS, { setItem })
    expect(setItem).toHaveBeenCalledWith(STORAGE_KEY, JSON.stringify(DEFAULT_WIDGETS))
    expect(() => saveWidgets(DEFAULT_WIDGETS, { setItem: () => { throw new Error('quota') } })).not.toThrow()
  })
})
