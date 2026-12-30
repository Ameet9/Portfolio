import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from './components/Dashboard'
import { ErrorBoundary } from './components/ErrorBoundary'
import * as api from './lib/api'
import { createResource, wrapPromise } from './lib/resource'

vi.mock('./lib/api', async (orig) => {
  const real = await orig<typeof import('./lib/api')>()
  return { ...real, fetchWidget: vi.fn(real.fetchWidget) }
})

const ms = (n: number) => act(async () => { await vi.advanceTimersByTimeAsync(n) })
const fast = { delayMs: 100, fail: false }
const allFast: api.BehaviourMap = { revenue: fast, users: fast, orders: fast, health: fast }
const panel = (name: string) => screen.getByRole('region', { name })

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(api.fetchWidget).mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('wrapPromise: the resource that Suspense reads', () => {
  it('throws the promise while pending, then returns the value, repeatedly', async () => {
    let resolve!: (v: number) => void
    const r = wrapPromise(new Promise<number>((res) => (resolve = res)))
    let thrown: unknown
    try { r.read() } catch (e) { thrown = e }
    expect(thrown).toBeInstanceOf(Promise)
    resolve(7)
    await thrown
    expect(r.read()).toBe(7)
    expect(r.read()).toBe(7)
  })
  it('throws the error (not a promise) once rejected, so an Error Boundary can catch it', async () => {
    const boom = new Error('nope')
    const r = wrapPromise(Promise.reject(boom))
    let thrown: unknown
    try { r.read() } catch (e) { thrown = e }
    await thrown
    expect(() => r.read()).toThrow(boom)
  })
  it('createResource starts the fetch immediately, not on first read()', () => {
    const fetcher = vi.fn(() => new Promise<number>(() => {}))
    createResource(fetcher)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

describe('Dashboard: loading', () => {
  it('shows a separate fallback in every panel, then fills each as its own data arrives', async () => {
    render(<Dashboard behaviour={{ revenue: { delayMs: 100, fail: false }, users: { delayMs: 300, fail: false }, orders: { delayMs: 500, fail: false }, health: { delayMs: 700, fail: false } }} />)
    expect(screen.getAllByRole('status')).toHaveLength(4)
    await ms(100)
    expect(within(panel('Revenue')).getByText(/128,450/)).toBeTruthy()
    expect(within(panel('Active users')).getByRole('status')).toBeTruthy()      // others still loading
    await ms(200); expect(within(panel('Active users')).getByText(/1,284/)).toBeTruthy()
    await ms(200); expect(within(panel('Latest orders')).getByText(/A-1001/)).toBeTruthy()
    await ms(200); expect(within(panel('System health')).getByText(/ok/)).toBeTruthy()
    expect(screen.queryAllByRole('status')).toHaveLength(0)
  })

  it('starts all four fetches in the same render pass (parallel), not one after another', async () => {
    render(<Dashboard behaviour={allFast} />)
    expect(vi.mocked(api.fetchWidget).mock.calls.map((c) => c[0]).sort()).toEqual(['health', 'orders', 'revenue', 'users'])
    await ms(100)                                    // a waterfall would need 400 ms
    expect(screen.queryAllByRole('status')).toHaveLength(0)
  })

  it('does not refetch when React re-renders the dashboard', async () => {
    const { rerender } = render(<Dashboard behaviour={allFast} />)
    await ms(100)
    rerender(<Dashboard behaviour={allFast} />)
    rerender(<Dashboard behaviour={allFast} />)
    expect(vi.mocked(api.fetchWidget)).toHaveBeenCalledTimes(4)
  })
})

describe('Dashboard: isolation and retry', () => {
  it('one failing widget shows its own error while the other three render normally', async () => {
    render(<Dashboard behaviour={{ ...allFast, orders: { delayMs: 100, fail: true } }} />)
    await ms(100)
    expect(within(panel('Latest orders')).getByRole('alert').textContent).toMatch(/orders service unavailable/)
    expect(within(panel('Revenue')).getByText(/128,450/)).toBeTruthy()
    expect(within(panel('Active users')).getByText(/1,284/)).toBeTruthy()
    expect(within(panel('System health')).getByText(/ok/)).toBeTruthy()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('a slow widget does not block the others', async () => {
    render(<Dashboard behaviour={{ ...allFast, users: { delayMs: 5000, fail: false } }} />)
    await ms(100)
    expect(within(panel('Revenue')).getByText(/128,450/)).toBeTruthy()
    expect(within(panel('Active users')).getByRole('status')).toBeTruthy()
    await ms(4900)
    expect(within(panel('Active users')).getByText(/1,284/)).toBeTruthy()
  })

  it('Retry refetches ONLY the broken widget and recovers it', async () => {
    const behaviour: api.BehaviourMap = { ...allFast, orders: { delayMs: 100, fail: true } }
    render(<Dashboard behaviour={behaviour} />)
    await ms(100)
    behaviour.orders!.fail = false                                   // the backend recovers
    fireEvent.click(within(panel('Latest orders')).getByRole('button', { name: 'Retry' }))
    expect(within(panel('Latest orders')).getByRole('status')).toBeTruthy()       // loading again
    await ms(100)
    expect(within(panel('Latest orders')).getByText(/A-1001/)).toBeTruthy()
    const calls = vi.mocked(api.fetchWidget).mock.calls.map((c) => c[0])
    expect(calls.filter((c) => c === 'orders')).toHaveLength(2)
    for (const other of ['revenue', 'users', 'health']) expect(calls.filter((c) => c === other)).toHaveLength(1)
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
  })

  it('a retry that fails again shows the error again instead of looping', async () => {
    render(<Dashboard behaviour={{ ...allFast, orders: { delayMs: 100, fail: true } }} />)
    await ms(100)
    fireEvent.click(within(panel('Latest orders')).getByRole('button', { name: 'Retry' }))
    await ms(100)
    expect(within(panel('Latest orders')).getByRole('alert')).toBeTruthy()
  })
})

describe('ErrorBoundary', () => {
  it('catches render errors, wraps non-Error throws, and keeps siblings alive', () => {
    const Bad = (): never => { throw 'a string, not an Error' }
    render(
      <div>
        <ErrorBoundary fallback={(e) => <p role="alert">caught: {e.message}</p>}><Bad /></ErrorBoundary>
        <p>sibling</p>
      </div>,
    )
    expect(screen.getByRole('alert').textContent).toBe('caught: a string, not an Error')
    expect(screen.getByText('sibling')).toBeTruthy()
  })
})

describe('why render-as-you-fetch: the waterfall', () => {
  // Child reads its resource that is created when the CHILD renders (fetch-on-render) vs created up front.
  const delay = <T,>(v: T, n: number) => new Promise<T>((r) => setTimeout(() => r(v), n))

  function Child({ make }: { make: () => ReturnType<typeof createResource<string>> }) {
    const res = useOnce(make)
    return <p>child:{res.read()}</p>
  }
  const cache = new WeakMap<object, unknown>()
  function useOnce<T>(make: () => T): T {                       // stand-in for a per-component cache
    const key = make as object
    if (!cache.has(key)) cache.set(key, make())
    return cache.get(key) as T
  }
  function Parent({ parentRes, makeChild }: { parentRes: ReturnType<typeof createResource<string>>; makeChild: () => ReturnType<typeof createResource<string>> }) {
    return (
      <div>
        <p>parent:{parentRes.read()}</p>
        <Suspense fallback={<p>child loading</p>}><Child make={makeChild} /></Suspense>
      </div>
    )
  }

  it('child fetch starting only after the parent renders takes 2x; starting both up front takes 1x', async () => {
    // fetch-on-render: the child's fetch begins when the child first renders (after the parent's data arrived)
    const waterfallChild = () => createResource(() => delay('c', 1000))
    render(<Suspense fallback={<p>loading</p>}><Parent parentRes={createResource(() => delay('p', 1000))} makeChild={waterfallChild} /></Suspense>)
    await ms(1000)
    expect(screen.getByText('parent:p')).toBeTruthy()
    expect(screen.queryByText('child:c')).toBeNull()             // child only just started fetching
    await ms(1000)
    expect(screen.getByText('child:c')).toBeTruthy()             // total 2000 ms
    cleanup()

    // render-as-you-fetch: both fetches start before rendering
    const childRes = createResource(() => delay('c', 1000))
    render(<Suspense fallback={<p>loading</p>}><Parent parentRes={createResource(() => delay('p', 1000))} makeChild={() => childRes} /></Suspense>)
    await ms(1000)
    expect(screen.getByText('parent:p')).toBeTruthy()
    expect(screen.getByText('child:c')).toBeTruthy()             // total 1000 ms
  })
})

describe('behaviourFromQuery (untrusted URL input)', () => {
  it('parses fail and slow, and ignores unknown names and bad numbers', () => {
    expect(api.behaviourFromQuery('?fail=orders,health&slow=users:5000')).toEqual({
      orders: { fail: true }, health: { fail: true }, users: { delayMs: 5000, fail: false },
    })
    expect(api.behaviourFromQuery('?fail=__proto__,constructor,nope&slow=users:abc,revenue:-5,orders:999999')).toEqual({})
    expect(api.behaviourFromQuery('')).toEqual({})
  })
})
