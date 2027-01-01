import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { burn, filterItems, makeItems } from './data'
import { SmoothFilter, type Mode } from './SmoothFilter'

afterEach(cleanup)

describe('data', () => {
  it('generates the requested count deterministically with unique ids', () => {
    const a = makeItems(500, 7)
    expect(a).toHaveLength(500)
    expect(new Set(a.map((i) => i.id)).size).toBe(500)
    expect(makeItems(500, 7)).toEqual(a)
    expect(makeItems(500, 8)).not.toEqual(a)
    expect(makeItems(0)).toEqual([])
    expect(a.every((it) => it.name.endsWith(` ${it.id}`))).toBe(true) // the id makes every name unique
  })

  it('rejects a bad count', () => {
    for (const bad of [-1, 1.5, NaN]) expect(() => makeItems(bad)).toThrow(RangeError)
  })

  it('filters case-insensitively on name or description and treats blank as match-all', () => {
    const items = [
      { id: 0, name: 'Alpha one', description: 'first' },
      { id: 1, name: 'beta two', description: 'ALPHA inside description' },
      { id: 2, name: 'gamma', description: 'nothing' },
    ]
    expect(filterItems(items, 'alpha').map((i) => i.id)).toEqual([0, 1])
    expect(filterItems(items, '  GAMMA ').map((i) => i.id)).toEqual([2])
    expect(filterItems(items, '   ')).toHaveLength(3)
    expect(filterItems(items, '')).not.toBe(items) // a copy, never the caller's array
    expect(filterItems(items, 'zzz')).toEqual([])
  })

  it('burn is deterministic and does work proportional to its argument', () => {
    expect(burn(1000)).toBe(burn(1000))
    expect(burn(0)).toBe(0)
    expect(burn(1000)).toBeGreaterThan(0)
    const t0 = performance.now()
    burn(2_000_000)
    expect(performance.now() - t0).toBeGreaterThan(0)
  })
})

const items = makeItems(300, 3)
const word = items[0].name.split(' ')[0]

describe.each(['naive', 'deferred', 'transition'] as Mode[])('SmoothFilter (%s) - behaviour', (mode) => {
  it('eventually shows exactly the rows that match what was typed', async () => {
    render(<SmoothFilter items={items} mode={mode} rowCost={1} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(300)
    await act(async () => {
      fireEvent.change(screen.getByLabelText('filter'), { target: { value: word } })
    })
    const expected = filterItems(items, word).length
    expect(expected).toBeGreaterThan(0)
    expect(expected).toBeLessThan(300)
    expect(screen.getAllByRole('listitem')).toHaveLength(expected)
    expect((screen.getByLabelText('filter') as HTMLInputElement).value).toBe(word)
    expect(screen.getByRole('status').textContent).toBe('up to date')
  })

  it('shows an empty list for a query that matches nothing and recovers when cleared', async () => {
    render(<SmoothFilter items={items} mode={mode} rowCost={1} />)
    const input = screen.getByLabelText('filter')
    await act(async () => { fireEvent.change(input, { target: { value: 'qqqqzzzz' } }) })
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    await act(async () => { fireEvent.change(input, { target: { value: '' } }) })
    expect(screen.getAllByRole('listitem')).toHaveLength(300)
  })
})

// --- the part that actually differs between modes: what is visible BEFORE the low-priority work runs --------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function typeLikeAUser(mode: Mode, keystrokes: string[], rowCost: number) {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = false // observe real scheduling instead of act()'s flush-everything
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const commits: string[] = []
  flushSync(() => root.render(<SmoothFilter items={makeItems(1500, 3)} mode={mode} rowCost={rowCost} onListCommit={(q) => commits.push(q)} />))
  await sleep(50) // let the mount finish (the deferred value needs a second pass)
  const input = host.querySelector('input')!
  const list = () => host.querySelector('ul')!.getAttribute('data-query')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  const commitsAtStart = commits.length

  const sync: { inputValue: string; listQuery: string | null; ms: number }[] = []
  for (const text of keystrokes) {
    const t0 = performance.now()
    setter.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await Promise.resolve() // React flushes the urgent (sync-lane) update in a microtask
    sync.push({ inputValue: input.value, listQuery: list(), ms: performance.now() - t0 })
  }
  const listCommitsWhileTyping = commits.length - commitsAtStart
  const lastText = keystrokes[keystrokes.length - 1]
  const deadline = performance.now() + 15000
  while (list() !== lastText && performance.now() < deadline) await sleep(20)
  await sleep(60) // passive effects (our commit counter) run just after the DOM commit
  const settled = list()
  const listCommitsTotal = commits.length - commitsAtStart
  root.unmount()
  host.remove()
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  return { sync, settled, listCommitsWhileTyping, listCommitsTotal }
}

describe('SmoothFilter - responsiveness (real scheduling, jsdom)', () => {
  const keys = ['a', 'am', 'amb', 'ambe', 'amber']

  it('naive mode renders the heavy list inside every keystroke', async () => {
    const r = await typeLikeAUser('naive', keys, 3000)
    expect(r.sync.map((s) => s.inputValue)).toEqual(keys)
    expect(r.sync.map((s) => s.listQuery)).toEqual(keys) // list already caught up each time = it blocked
    expect(r.listCommitsTotal).toBe(keys.length)
    expect(r.settled).toBe('amber')
    console.log('naive      per-keystroke ms:', r.sync.map((s) => Math.round(s.ms)).join(' '))
  }, 60000)

  it('transition mode keeps the input current while the list lags, then catches up', async () => {
    const r = await typeLikeAUser('transition', keys, 3000)
    expect(r.sync.map((s) => s.inputValue)).toEqual(keys) // input is never behind
    expect(r.sync.every((s) => s.listQuery === '')).toBe(true) // list did not run inside any keystroke
    expect(r.settled).toBe('amber') // and it does eventually show the final query
    expect(r.listCommitsTotal).toBeGreaterThanOrEqual(1)
    expect(r.listCommitsTotal).toBeLessThan(keys.length) // intermediate queries were skipped, not all rendered
    console.log('transition per-keystroke ms:', r.sync.map((s) => Math.round(s.ms)).join(' '), '| list commits', r.listCommitsTotal, 'vs', keys.length)
  }, 60000)

  it('deferred-value mode keeps the input current while the list lags, then catches up', async () => {
    const r = await typeLikeAUser('deferred', keys, 3000)
    expect(r.sync.map((s) => s.inputValue)).toEqual(keys)
    expect(r.sync.every((s) => s.listQuery === '')).toBe(true)
    expect(r.settled).toBe('amber')
    expect(r.listCommitsTotal).toBeGreaterThanOrEqual(1)
    expect(r.listCommitsTotal).toBeLessThan(keys.length)
    console.log('deferred   per-keystroke ms:', r.sync.map((s) => Math.round(s.ms)).join(' '), '| list commits', r.listCommitsTotal, 'vs', keys.length)
  }, 60000)

  it('the urgent update is much cheaper in the concurrent modes than in naive mode', async () => {
    const naive = await typeLikeAUser('naive', keys, 3000)
    const conc = await typeLikeAUser('transition', keys, 3000)
    const sum = (r: typeof naive) => r.sync.reduce((a, s) => a + s.ms, 0)
    expect(sum(conc)).toBeLessThan(sum(naive) / 2)
  }, 120000)
})

describe('SmoothFilter - pending indicator', () => {
  it.each(['transition', 'deferred'] as Mode[])('is shown while the %s update is pending and cleared afterwards', async (mode) => {
    ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = false
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    flushSync(() => root.render(<SmoothFilter items={makeItems(1500, 3)} mode={mode} rowCost={3000} />))
    await sleep(30)
    const input = host.querySelector('input')!
    const status = () => host.querySelector('[role=status]')!
    expect(status().textContent).toBe('up to date')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'amber')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await Promise.resolve()
    expect(status().textContent).toBe('updating…')
    const deadline = performance.now() + 15000
    while (status().textContent !== 'up to date' && performance.now() < deadline) await sleep(20)
    expect(status().textContent).toBe('up to date')
    root.unmount()
    host.remove()
    ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  }, 60000)
})

describe('SmoothFilter - data changes', () => {
  it('re-filters when the items prop changes even though the query does not', async () => {
    const a = [{ id: 1, name: 'amber one', description: 'x' }]
    const b = [{ id: 1, name: 'amber one', description: 'x' }, { id: 2, name: 'amber two', description: 'y' }]
    const { rerender } = render(<SmoothFilter items={a} mode="naive" rowCost={1} />)
    await act(async () => { fireEvent.change(screen.getByLabelText('filter'), { target: { value: 'amber' } }) })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    rerender(<SmoothFilter items={b} mode="naive" rowCost={1} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })
})
