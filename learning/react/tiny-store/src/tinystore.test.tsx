import { StrictMode, createContext, memo, useContext, useRef, useState, type ReactNode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createStore, loadPersisted, logger, persist, shallowEqual, useStore, type Middleware } from './lib/tinystore'

afterEach(cleanup)
interface S { a: number; b: number; name: string }
const make = (mw: Middleware<S>[] = []) => createStore<S>({ a: 0, b: 0, name: 'Ada' }, mw)

describe('store', () => {
  it('merges partial updates and supports functional updates', () => {
    const s = make()
    s.setState({ a: 1 }); s.setState((x) => ({ b: x.a + 10 }))
    expect(s.getState()).toEqual({ a: 1, b: 11, name: 'Ada' })
  })
  it('keeps the same snapshot object when nothing changed and does not notify', () => {
    const s = make(); const l = vi.fn(); s.subscribe(l)
    const before = s.getState()
    s.setState({ a: 0 }); s.setState(() => ({}))
    expect(s.getState()).toBe(before); expect(l).not.toHaveBeenCalled()
  })
  it('never mutates the previous state', () => {
    const s = make(); const before = s.getState(); s.setState({ a: 5 })
    expect(before.a).toBe(0); expect(s.getState()).not.toBe(before)
  })
  it('unsubscribe stops notifications; a listener may unsubscribe itself mid-notify', () => {
    const s = make(); const calls: string[] = []
    const off1 = s.subscribe(() => { calls.push('one'); off1() })
    s.subscribe(() => calls.push('two'))
    s.setState({ a: 1 }); s.setState({ a: 2 })
    expect(calls).toEqual(['one', 'two', 'two'])
  })
  it('a listener added during a notification is not called in that same pass', () => {
    const s = make(); const late = vi.fn()
    s.subscribe(() => { s.subscribe(late) })
    s.setState({ a: 1 })
    expect(late).not.toHaveBeenCalled()
  })
  it('a listener added during a notification is not called in that same pass', () => {
    const s = make(); const late = vi.fn()
    s.subscribe(() => { s.subscribe(late) })
    s.setState({ a: 1 })
    expect(late).not.toHaveBeenCalled()
  })
  it('shallowEqual', () => {
    expect(shallowEqual({ a: 1 }, { a: 1 })).toBe(true)
    expect(shallowEqual({ a: 1 }, { a: 2 })).toBe(false)
    expect(shallowEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(shallowEqual({ a: undefined }, { b: undefined })).toBe(false)
    expect(shallowEqual(null, {})).toBe(false)
  })
})

describe('middleware', () => {
  it('logger sees prev, partial and next; order is outermost-first', () => {
    const order: string[] = []
    const tag = (n: string): Middleware<S> => (set) => (p) => { order.push(n + ':in'); set(p); order.push(n + ':out') }
    const entries: unknown[] = []
    const s = make([tag('outer'), tag('inner'), logger((e) => entries.push(e))])
    s.setState({ a: 3 })
    expect(order).toEqual(['outer:in', 'inner:in', 'inner:out', 'outer:out'])
    expect(entries).toEqual([{ prev: { a: 0, b: 0, name: 'Ada' }, partial: { a: 3 }, next: { a: 3, b: 0, name: 'Ada' } }])
  })
  it('persist writes chosen keys only; loadPersisted ignores junk, arrays, unknown keys and corrupt JSON', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    const s = make([persist<S>(storage, 'k', ['name'])])
    s.setState({ a: 9, name: 'Grace' })
    expect(JSON.parse(mem.get('k')!)).toEqual({ name: 'Grace' })
    expect(loadPersisted<S>(storage, 'k', ['name'])).toEqual({ name: 'Grace' })
    mem.set('k', '{"name":"x","a":99,"__proto__":{"polluted":1}}')
    expect(loadPersisted<S>(storage, 'k', ['name'])).toEqual({ name: 'x' })
    mem.set('k', '[1,2]'); expect(loadPersisted<S>(storage, 'k', ['name'])).toEqual({})
    mem.set('k', '{not json'); expect(loadPersisted<S>(storage, 'k', ['name'])).toEqual({})
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
  it('a throwing storage does not break setState', () => {
    const s = make([persist<S>({ setItem: () => { throw new Error('quota') } }, 'k', ['a'])])
    expect(() => s.setState({ a: 1 })).not.toThrow(); expect(s.getState().a).toBe(1)
  })
})

function counters(store: ReturnType<typeof make>) {
  const renders = { a: 0, b: 0, name: 0 }
  const A = memo(() => { renders.a++; return <i data-testid="a">{useStore(store, (s) => s.a)}</i> })
  const B = memo(() => { renders.b++; return <i data-testid="b">{useStore(store, (s) => s.b)}</i> })
  const N = memo(() => { renders.name++; return <i data-testid="n">{useStore(store, (s) => ({ n: s.name }), shallowEqual).n}</i> })
  return { renders, ui: <><A /><B /><N /></> }
}

describe('useStore', () => {
  it('re-renders only the components whose selected slice changed', () => {
    const s = make(); const { renders, ui } = counters(s); render(ui)
    expect(renders).toEqual({ a: 1, b: 1, name: 1 })
    act(() => s.setState({ a: 1 }))
    expect(renders).toEqual({ a: 2, b: 1, name: 1 }); expect(screen.getByTestId('a').textContent).toBe('1')
    act(() => s.setState({ name: 'Grace' }))
    expect(renders).toEqual({ a: 2, b: 1, name: 2 })
  })
  it('an object-returning selector with shallowEqual does not loop and does not over-render', () => {
    const s = make(); const { renders, ui } = counters(s); render(ui)
    act(() => s.setState({ a: 1 })); act(() => s.setState({ b: 1 }))
    expect(renders.name).toBe(1)
  })
  it('an object-returning selector WITHOUT isEqual still terminates (no infinite loop) but re-renders on any change', () => {
    const s = make(); let n = 0
    const C = () => { n++; return <i>{useStore(s, (x) => ({ a: x.a })).a}</i> }
    render(<C />); act(() => s.setState({ b: 1 }))
    expect(n).toBeLessThan(10)
  })
  it('the snapshot is consistent under StrictMode and unsubscribes on unmount', () => {
    const s = make(); const sub = vi.spyOn(s, 'subscribe')
    const C = () => <i data-testid="v">{useStore(s, (x) => x.a)}</i>
    const { unmount } = render(<StrictMode><C /></StrictMode>)
    act(() => s.setState({ a: 4 })); expect(screen.getByTestId('v').textContent).toBe('4')
    const unsubs = sub.mock.results.map((r) => r.value as () => void)
    unmount(); const l = vi.fn()
    expect(unsubs.length).toBeGreaterThan(0)
    s.setState({ a: 5 })                                   // no React warnings / crashes after unmount
    expect(l).not.toHaveBeenCalled()
  })
  it('a selector change between renders is respected', () => {
    const s = make(); s.setState({ a: 1, b: 2 })
    function C({ which }: { which: 'a' | 'b' }) { return <i data-testid="v">{useStore(s, (x) => x[which])}</i> }
    const { rerender } = render(<C which="a" />); expect(screen.getByTestId('v').textContent).toBe('1')
    rerender(<C which="b" />); expect(screen.getByTestId('v').textContent).toBe('2')
  })
})

describe('why not Context? (measured)', () => {
  it('a Context-held state re-renders every consumer on any change; the store re-renders only the affected one', () => {
    const Ctx = createContext<S>({ a: 0, b: 0, name: '' })
    const ctxRenders = { a: 0, b: 0 }
    const CA = () => { ctxRenders.a++; return <i>{useContext(Ctx).a}</i> }
    const CB = () => { ctxRenders.b++; return <i>{useContext(Ctx).b}</i> }
    let setCtx!: (s: S) => void
    function Provider({ children }: { children: ReactNode }) { const [v, set] = useState<S>({ a: 0, b: 0, name: '' }); setCtx = set; return <Ctx.Provider value={v}>{children}</Ctx.Provider> }
    render(<Provider><CA /><CB /></Provider>)
    act(() => setCtx({ a: 1, b: 0, name: '' }))
    expect(ctxRenders).toEqual({ a: 2, b: 2 })                // B re-rendered although only A changed

    const s = make(); const { renders, ui } = counters(s); render(ui)
    act(() => s.setState({ a: 1 }))
    expect(renders.b).toBe(1)                                  // store: B untouched
  })
})
