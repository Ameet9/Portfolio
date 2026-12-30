/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { highlight } from './lib/highlight'
import { makeSearch } from './lib/mockApi'
import { useDebouncedSearch, type Options } from './lib/useDebouncedSearch'
import TypeaheadBox from './components/TypeaheadBox.vue'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

/** A search function whose responses the test releases by hand, in any order. */
function controllable() {
  const calls: { q: string; signal: AbortSignal; resolve: (v: string[]) => void; reject: (e: unknown) => void }[] = []
  const fn = (q: string, signal: AbortSignal) => new Promise<string[]>((resolve, reject) => { calls.push({ q, signal, resolve, reject }) })
  return { fn, calls }
}
function setup(opts?: Options) {
  const c = controllable()
  const scope = effectScope()
  const s = scope.run(() => useDebouncedSearch<string>(c.fn, opts))!
  return { ...c, ...s, scope }
}
const type = async (s: { query: { value: string } }, text: string) => { s.query.value = text; await nextTick() }
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await nextTick() }

describe('debouncing', () => {
  it('does not search until typing pauses, then searches once with the final text', async () => {
    const s = setup({ delay: 300 })
    await type(s, 'l'); vi.advanceTimersByTime(100)
    await type(s, 'la'); vi.advanceTimersByTime(100)
    await type(s, 'lap'); vi.advanceTimersByTime(299)
    expect(s.calls).toHaveLength(0)
    vi.advanceTimersByTime(2)
    expect(s.calls.map((c) => c.q)).toEqual(['lap'])
  })
  it('trims, and queries shorter than minLength clear instead of searching', async () => {
    const s = setup({ delay: 10, minLength: 2 })
    await type(s, '  a '); vi.advanceTimersByTime(50)
    expect(s.calls).toHaveLength(0)
    await type(s, '  ab '); vi.advanceTimersByTime(50)
    expect(s.calls.map((c) => c.q)).toEqual(['ab'])
  })
})

describe('stale responses', () => {
  it('NAIVE: every keystroke searches, and a slow old response overwrites the new one (the bug)', async () => {
    const s = setup({ debounce: false, cancel: false, guard: false })
    await type(s, 'l'); await type(s, 'la'); await type(s, 'lap')
    expect(s.calls.map((c) => c.q)).toEqual(['l', 'la', 'lap'])
    s.calls[2].resolve(['lap result']); await flush()
    s.calls[0].resolve(['STALE l result']); await flush()             // the one-letter request finally returns
    expect(s.results.value).toEqual(['STALE l result'])                 // wrong: the user typed "lap"
  })

  it('abort: starting a new search aborts the previous request', async () => {
    const s = setup({ delay: 10 })
    await type(s, 'la'); vi.advanceTimersByTime(20)
    await type(s, 'lap'); vi.advanceTimersByTime(20)
    expect(s.calls[0].signal.aborted).toBe(true); expect(s.calls[1].signal.aborted).toBe(false)
  })

  it('sequence guard: a stale response is dropped even if the request ignored the abort', async () => {
    const s = setup({ delay: 10 })
    await type(s, 'la'); vi.advanceTimersByTime(20)
    await type(s, 'lap'); vi.advanceTimersByTime(20)
    s.calls[1].resolve(['lap result']); await flush()
    s.calls[0].resolve(['STALE la result']); await flush()              // arrives late, never aborted properly
    expect(s.results.value).toEqual(['lap result'])
  })

  it('abort alone (guard off) also protects when the transport honours it', async () => {
    const s = setup({ delay: 10, guard: false })
    await type(s, 'la'); vi.advanceTimersByTime(20)
    await type(s, 'lap'); vi.advanceTimersByTime(20)
    s.calls[0].reject(new DOMException('Aborted', 'AbortError')); await flush()
    s.calls[1].resolve(['lap result']); await flush()
    expect(s.results.value).toEqual(['lap result']); expect(s.error.value).toBeNull()
  })

  it('clearing the box cancels in-flight work and a late response cannot repopulate the list', async () => {
    const s = setup({ delay: 10 })
    await type(s, 'lap'); vi.advanceTimersByTime(20)
    expect(s.loading.value).toBe(true)
    await type(s, '')
    expect(s.calls[0].signal.aborted).toBe(true); expect(s.loading.value).toBe(false); expect(s.results.value).toEqual([])
    s.calls[0].resolve(['late']); await flush()
    expect(s.results.value).toEqual([])
  })
})

describe('state', () => {
  it('loading is true from request to response, and results arrive', async () => {
    const s = setup({ delay: 10 })
    await type(s, 'x'); expect(s.loading.value).toBe(false)
    vi.advanceTimersByTime(20); expect(s.loading.value).toBe(true)
    s.calls[0].resolve(['a', 'b']); await flush()
    expect(s.loading.value).toBe(false); expect(s.results.value).toEqual(['a', 'b'])
  })
  it('a failure sets an error and clears results; the next search clears the error', async () => {
    const s = setup({ delay: 10 })
    await type(s, 'x'); vi.advanceTimersByTime(20)
    s.calls[0].reject(new Error('500')); await flush()
    expect(s.error.value).toBeTruthy(); expect(s.results.value).toEqual([]); expect(s.loading.value).toBe(false)
    await type(s, 'xy'); vi.advanceTimersByTime(20)
    expect(s.error.value).toBeNull()
  })
  it('an error from a superseded request is ignored', async () => {
    const s = setup({ delay: 10 })
    await type(s, 'a'); vi.advanceTimersByTime(20)
    await type(s, 'ab'); vi.advanceTimersByTime(20)
    s.calls[0].reject(new Error('old failure')); await flush()
    expect(s.error.value).toBeNull()
  })
  it('stopping the scope clears the timer and aborts the request in flight', async () => {
    const s = setup({ delay: 100 })
    await type(s, 'abc'); s.scope.stop(); vi.advanceTimersByTime(500)
    expect(s.calls).toHaveLength(0)                                    // pending debounce never fires
    const t = setup({ delay: 10 })
    await type(t, 'abc'); vi.advanceTimersByTime(20); t.scope.stop()
    expect(t.calls[0].signal.aborted).toBe(true)
  })
})

describe('highlight', () => {
  it('splits case-insensitively, keeps original casing, handles several matches', () => {
    expect(highlight('Laptop lap', 'LAP')).toEqual([
      { text: 'Lap', match: true }, { text: 'top ', match: false }, { text: 'lap', match: true }])
  })
  it('treats regex characters literally and handles empty or missing matches', () => {
    expect(highlight('a.c a*c', '.')).toEqual([{ text: 'a', match: false }, { text: '.', match: true }, { text: 'c a*c', match: false }])
    expect(highlight('abc', '(')).toEqual([{ text: 'abc', match: false }])
    expect(highlight('abc', '  ')).toEqual([{ text: 'abc', match: false }])
    expect(highlight('', 'a')).toEqual([{ text: '', match: false }])
  })
})

describe('mock api', () => {
  it('rejects with AbortError when the signal is aborted before or during the wait', async () => {
    const api = makeSearch({ latency: () => 50 })
    const c = new AbortController()
    const p = api('lap', c.signal); c.abort()
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    await expect(api('lap', c.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('TypeaheadBox component', () => {
  const rows = [{ id: 1, name: 'laptop 1' }, { id: 2, name: '<img src=x onerror=alert(1)> lap' }]
  const search = async () => rows
  async function typed(text: string) {
    const w = mount(TypeaheadBox as any, { props: { search, options: { delay: 10 } }, attachTo: document.body })
    await w.find('input').setValue(text)
    await vi.advanceTimersByTimeAsync(20); await flush()
    return w
  }
  it('shows results with the matched text in <mark>, and renders hostile text inertly', async () => {
    const w = await typed('lap')
    const opts = w.findAll('[role=option]')
    expect(opts).toHaveLength(2)
    expect(opts[0].find('mark').text()).toBe('lap')
    expect(w.find('img').exists()).toBe(false)
    expect(opts[1].text()).toContain('<img src=x onerror=alert(1)>')
    expect(w.find('[role=status]').text()).toContain('2 results')
    w.unmount()
  })
  it('is a combobox with a listbox and supports arrow keys, Enter and Escape', async () => {
    const w = await typed('lap')
    const input = w.find('input')
    expect(input.attributes('role')).toBe('combobox'); expect(w.find('ul').attributes('role')).toBe('listbox')
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).toBe(w.findAll('[role=option]')[0].attributes('id'))
    await input.trigger('keydown', { key: 'ArrowDown' }); await input.trigger('keydown', { key: 'ArrowDown' })
    expect(w.findAll('[role=option]')[0].attributes('aria-selected')).toBe('true')       // wraps around
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('select')![0][0]).toEqual(rows[0])
    expect((input.element as HTMLInputElement).value).toBe('laptop 1')
    await input.trigger('keydown', { key: 'Escape' })
    expect(input.attributes('aria-expanded')).toBe('false')
    w.unmount()
  })
})
