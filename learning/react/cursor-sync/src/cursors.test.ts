import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMessage, backoffDelay, parseServerMessage, markIdle, throttleLatest, type CursorMap } from './lib/cursors'

const col = '#e4572e'
describe('parseServerMessage', () => {
  it('accepts valid frames and clamps coordinates', () => {
    expect(parseServerMessage(JSON.stringify({ type: 'cursor', id: 'a', x: 2, y: -1 }))).toEqual({ type: 'cursor', id: 'a', x: 1, y: 0 })
    expect(parseServerMessage(JSON.stringify({ type: 'join', id: 'a', name: 'Ada', color: col }))).toMatchObject({ type: 'join', name: 'Ada' })
    expect(parseServerMessage(JSON.stringify({ type: 'leave', id: 'a' }))).toEqual({ type: 'leave', id: 'a' })
  })
  it.each([
    'not json', '', '[]', 'null', '{"type":"cursor"}', '{"type":"cursor","id":"a","x":"1","y":0}',
    '{"type":"cursor","id":"a","x":null,"y":0}', '{"type":"join","id":"a","name":"x","color":"red"}',
    '{"type":"join","id":"a","name":"' + 'x'.repeat(21) + '","color":"#e4572e"}', '{"type":"nope"}',
    '{"type":"cursor","id":"' + 'a'.repeat(65) + '","x":0,"y":0}',
  ])('drops invalid frame %s', (raw) => expect(parseServerMessage(raw)).toBeNull())
  it('rejects non-string and oversized frames', () => {
    expect(parseServerMessage(123)).toBeNull(); expect(parseServerMessage(new ArrayBuffer(4))).toBeNull()
    expect(parseServerMessage(' '.repeat(20_001))).toBeNull()
  })
  it('hello filters bad peers and bounds the list', () => {
    const peers = [{ id: 'p1', name: 'A', color: col, x: 0.1, y: 0.2 }, { id: 'p2', name: '', color: col, x: 0, y: 0 }, { id: 'p3', name: 'C', color: 'x', x: 0, y: 0 }]
    const m = parseServerMessage(JSON.stringify({ type: 'hello', id: 'me', name: 'Me', color: col, peers }))
    expect(m && m.type === 'hello' && m.peers.map((p) => p.id)).toEqual(['p1'])
    const many = Array.from({ length: 250 }, (_, i) => ({ id: 'p' + i, name: 'n', color: col, x: 0, y: 0 }))
    const big = parseServerMessage(JSON.stringify({ type: 'hello', id: 'me', name: 'Me', color: col, peers: many }))
    expect(big && big.type === 'hello' && big.peers.length).toBe(200)
  })
})

describe('applyMessage', () => {
  const base: CursorMap = { a: { id: 'a', name: 'A', color: col, x: 0.5, y: 0.5, seen: 1, idle: false } }
  it('moves, joins, leaves', () => {
    const moved = applyMessage(base, { type: 'cursor', id: 'a', x: 0.1, y: 0.9 }, 5, 'me')
    expect(moved.a).toMatchObject({ x: 0.1, y: 0.9, seen: 5, name: 'A' })
    expect(applyMessage(base, { type: 'join', id: 'b', name: 'B', color: col }, 2, 'me').b.name).toBe('B')
    expect(applyMessage(base, { type: 'leave', id: 'a' }, 2, 'me')).toEqual({})
  })
  it('ignores moves from unknown peers and anything about self', () => {
    expect(applyMessage(base, { type: 'cursor', id: 'ghost', x: 0, y: 0 }, 2, 'me')).toBe(base)
    expect(applyMessage(base, { type: 'join', id: 'me', name: 'Me', color: col }, 2, 'me')).toBe(base)
    expect(applyMessage(base, { type: 'leave', id: 'zzz' }, 2, 'me')).toBe(base)
  })
  it('hello replaces state with the peer list excluding self', () => {
    const s = applyMessage(base, { type: 'hello', id: 'me', name: 'Me', color: col, peers: [{ id: 'x', name: 'X', color: col, x: 0, y: 1 }, { id: 'me', name: 'Me', color: col, x: 0, y: 0 }] }, 9, null)
    expect(Object.keys(s)).toEqual(['x'])
  })
})

describe('markIdle', () => {
  const mk = (seen: number, idle = false) => ({ id: 'a', name: 'A', color: col, x: 0, y: 0, seen, idle })
  it('flags silent peers as idle but keeps them', () => {
    const s: CursorMap = { a: mk(0), b: { ...mk(900), id: 'b' } }
    const r = markIdle(s, 1000, 500)
    expect(Object.keys(r)).toEqual(['a', 'b']); expect(r.a.idle).toBe(true); expect(r.b.idle).toBe(false)
  })
  it('returns the same object when nothing changes', () => {
    const s: CursorMap = { a: mk(0) }
    expect(markIdle(s, 1000, 5000)).toBe(s)
    const idleAlready: CursorMap = { a: mk(0, true) }
    expect(markIdle(idleAlready, 1000, 500)).toBe(idleAlready)
  })
  it('a move from an idle peer revives it (regression: peers used to be deleted and then ignored forever)', () => {
    let s: CursorMap = { a: mk(0) }
    s = markIdle(s, 10_000, 5000); expect(s.a.idle).toBe(true)
    s = applyMessage(s, { type: 'cursor', id: 'a', x: 0.3, y: 0.4 }, 10_001, 'me')
    expect(s.a).toMatchObject({ x: 0.3, y: 0.4, idle: false })
  })
})

describe('throttleLatest', () => {
  beforeEach(() => { vi.useFakeTimers() }); afterEach(() => { vi.useRealTimers() })
  it('sends the first call at once, limits the rest, and always delivers the latest value', () => {
    const calls: number[] = []; const t = throttleLatest((n: number) => calls.push(n), 100)
    t(1); t(2); t(3); t(4)
    expect(calls).toEqual([1])
    vi.advanceTimersByTime(100); expect(calls).toEqual([1, 4])
    vi.advanceTimersByTime(1000); expect(calls).toEqual([1, 4])
  })
  it('does at most one send per interval under a burst', () => {
    const calls: number[] = []; const t = throttleLatest((n: number) => calls.push(n), 50)
    for (let i = 0; i < 100; i++) { t(i); vi.advanceTimersByTime(5) }
    vi.advanceTimersByTime(100)
    expect(calls.length).toBeLessThanOrEqual(11); expect(calls[calls.length - 1]).toBe(99)
  })
  it('cancel drops the pending value', () => {
    const calls: number[] = []; const t = throttleLatest((n: number) => calls.push(n), 100)
    t(1); t(2); t.cancel(); vi.advanceTimersByTime(500); expect(calls).toEqual([1])
  })
})

describe('backoffDelay', () => {
  it('grows exponentially, is capped, and is jittered within [0, bound)', () => {
    expect(backoffDelay(0, 500, 15000, () => 0.999)).toBeLessThan(500)
    expect(backoffDelay(3, 500, 15000, () => 0.999)).toBeLessThan(4000)
    expect(backoffDelay(30, 500, 15000, () => 0.999)).toBeLessThan(15000)
    expect(backoffDelay(5, 500, 15000, () => 0)).toBe(0)
  })
})
