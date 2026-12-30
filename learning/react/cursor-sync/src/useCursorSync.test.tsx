import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CursorLayer } from './components/CursorLayer'
import { useCursorSync, type SocketLike } from './lib/useCursorSync'

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = []
  sent: string[] = []; closed = false
  onopen: SocketLike['onopen'] = null; onmessage: SocketLike['onmessage'] = null
  onclose: SocketLike['onclose'] = null; onerror: SocketLike['onerror'] = null
  constructor(public url: string) { FakeSocket.all.push(this) }
  send(d: string) { this.sent.push(d) }
  close() { this.closed = true }
  open() { this.onopen?.() }
  recv(o: unknown) { this.onmessage?.({ data: typeof o === 'string' ? o : JSON.stringify(o) }) }
  drop() { this.onclose?.() }
}
const col = '#17bebb'
const make = (u: string) => new FakeSocket(u)
const hello = { type: 'hello', id: 'me', name: 'Me', color: col, peers: [{ id: 'p', name: 'Pat', color: col, x: 0.2, y: 0.3 }] }

beforeEach(() => { FakeSocket.all = []; vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('useCursorSync', () => {
  it('connects, receives peers, applies moves, ignores garbage', () => {
    const { result } = renderHook(() => useCursorSync({ url: 'ws://x', makeSocket: make }))
    const s = FakeSocket.all[0]
    expect(result.current.status).toBe('connecting')
    act(() => { s.open(); s.recv(hello) })
    expect(result.current.status).toBe('open'); expect(result.current.selfId).toBe('me')
    expect(Object.keys(result.current.cursors)).toEqual(['p'])
    act(() => { s.recv({ type: 'cursor', id: 'p', x: 0.9, y: 0.1 }); s.recv('garbage'); s.recv({ type: 'cursor', id: 'p', x: 'bad', y: 0 }) })
    expect(result.current.cursors.p).toMatchObject({ x: 0.9, y: 0.1 })
    act(() => s.recv({ type: 'leave', id: 'p' }))
    expect(result.current.cursors).toEqual({})
  })

  it('sends the chosen name once connected and throttles moves, always sending the latest', () => {
    const { result } = renderHook(() => useCursorSync({ url: 'ws://x', name: 'Ada', makeSocket: make, sendIntervalMs: 100 }))
    const s = FakeSocket.all[0]
    act(() => s.open())
    expect(JSON.parse(s.sent[0])).toEqual({ type: 'name', name: 'Ada' })
    act(() => { for (let i = 1; i <= 10; i++) result.current.move(i / 10, 0.5) })
    expect(s.sent.filter((m) => m.includes('"move"')).length).toBe(1)
    act(() => { vi.advanceTimersByTime(100) })
    const moves = s.sent.filter((m) => m.includes('"move"')).map((m) => JSON.parse(m))
    expect(moves.length).toBe(2); expect(moves[1].x).toBe(1)
  })

  it('reconnects with backoff after a drop, clears stale cursors, and resets the attempt counter on success', () => {
    const { result } = renderHook(() => useCursorSync({ url: 'ws://x', makeSocket: make, random: () => 0.999 }))
    act(() => { FakeSocket.all[0].open(); FakeSocket.all[0].recv(hello) })
    act(() => FakeSocket.all[0].drop())
    expect(result.current.status).toBe('reconnecting'); expect(result.current.cursors).toEqual({})
    expect(FakeSocket.all.length).toBe(1)
    act(() => { vi.advanceTimersByTime(400) }); expect(FakeSocket.all.length).toBe(1)  // delay is 499 ms (jitter 0.999 of 500)
    act(() => { vi.advanceTimersByTime(100) }); expect(FakeSocket.all.length).toBe(2)   // attempt 0: under 500 ms
    act(() => FakeSocket.all[1].drop())                                                 // failed again, never opened
    act(() => { vi.advanceTimersByTime(1000) }); expect(FakeSocket.all.length).toBe(3) // attempt 1: under 1000 ms
    act(() => FakeSocket.all[2].open()); expect(result.current.status).toBe('open')
  })

  it('marks silent peers idle without forgetting them, and they come back on the next move', () => {
    vi.setSystemTime(0)
    const { result } = renderHook(() => useCursorSync({ url: 'ws://x', makeSocket: make, ttlMs: 3000 }))
    act(() => { FakeSocket.all[0].open(); FakeSocket.all[0].recv(hello) })
    expect(result.current.cursors.p.idle).toBe(false)
    act(() => { vi.advanceTimersByTime(5000) })
    expect(Object.keys(result.current.cursors)).toEqual(['p']); expect(result.current.cursors.p.idle).toBe(true)
    act(() => FakeSocket.all[0].recv({ type: 'cursor', id: 'p', x: 0.7, y: 0.7 }))
    expect(result.current.cursors.p).toMatchObject({ x: 0.7, idle: false })
  })

  it('re-rendering with new inline option functions does not reconnect', () => {
    const { rerender } = renderHook(() => useCursorSync({ url: 'ws://x', makeSocket: (u) => new FakeSocket(u), random: () => 0.5 }))
    act(() => FakeSocket.all[0].open())
    rerender(); rerender(); rerender()
    expect(FakeSocket.all.length).toBe(1); expect(FakeSocket.all[0].closed).toBe(false)
  })

  it('changing the url reconnects to the new one and closes the old socket', () => {
    const { rerender } = renderHook(({ u }) => useCursorSync({ url: u, makeSocket: make }), { initialProps: { u: 'ws://a' } })
    rerender({ u: 'ws://b' })
    expect(FakeSocket.all.map((s) => s.url)).toEqual(['ws://a', 'ws://b']); expect(FakeSocket.all[0].closed).toBe(true)
  })

  it('closes the socket on unmount and never reconnects afterwards', () => {
    const { unmount } = renderHook(() => useCursorSync({ url: 'ws://x', makeSocket: make }))
    const s = FakeSocket.all[0]
    act(() => s.open()); unmount()
    expect(s.closed).toBe(true)
    act(() => { s.drop(); vi.advanceTimersByTime(60_000) })
    expect(FakeSocket.all.length).toBe(1)
  })

  it('unmounting while reconnecting cancels the pending retry', () => {
    const { unmount } = renderHook(() => useCursorSync({ url: 'ws://x', makeSocket: make }))
    act(() => { FakeSocket.all[0].open(); FakeSocket.all[0].drop() })
    unmount()
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(FakeSocket.all.length).toBe(1)
  })
})

describe('CursorLayer', () => {
  it('renders idle cursors with an idle class', () => {
    const c = { h: { id: 'h', name: 'H', color: '#e4572e', x: 0.5, y: 0.5, seen: 0, idle: true } }
    render(<CursorLayer cursors={c} />)
    expect(screen.getByTestId('cursor').className).toContain('idle')
  })

  it('renders names as text, never as HTML', () => {
    const c = { h: { id: 'h', name: '<img src=x onerror=alert(1)>', color: '#e4572e', x: 0.5, y: 0.5, seen: 0, idle: false } }
    const { container } = render(<CursorLayer cursors={c} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(screen.getAllByTestId('cursor')).toHaveLength(1)
  })
})
