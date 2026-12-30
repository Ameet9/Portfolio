/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { compareValues, useTable, type Column } from './lib/useTable'
import HeadlessTable from './components/HeadlessTable.vue'

interface R { id: number; name: string; n: number | null; d?: Date }
const cols: Column<R>[] = [
  { key: 'name', label: 'Name' },
  { key: 'n', label: 'N' },
  { key: 'id', label: 'ID', sortable: false },
]
const mk = (rows: R[], pageSize = 3, initialSort?: { key: string; dir: 'asc' | 'desc' }[]) =>
  useTable(ref(rows), cols, { rowId: (r) => r.id, pageSize, initialSort })
const data: R[] = [
  { id: 1, name: 'delta', n: 4 }, { id: 2, name: 'alpha', n: 10 }, { id: 3, name: 'Charlie', n: 2 },
  { id: 4, name: 'bravo', n: null }, { id: 5, name: 'echo', n: 10 }, { id: 6, name: 'alpha', n: 1 },
  { id: 7, name: 'foxtrot', n: 7 },
]
const ids = (t: ReturnType<typeof mk>) => t.rows.value.map((r) => r.id)

describe('compareValues', () => {
  it('compares numbers numerically, strings naturally and case-insensitively', () => {
    expect(compareValues(2, 10)).toBeLessThan(0)
    expect(compareValues('file2', 'file10')).toBeLessThan(0)
    expect(compareValues('a', 'B')).toBeLessThan(0)
    expect(compareValues(new Date(1), new Date(2))).toBeLessThan(0)
  })
})

describe('sorting', () => {
  it('cycles asc -> desc -> none on one column', () => {
    const t = mk(data, 99)
    t.toggleSort('n'); expect(t.ariaSort('n')).toBe('ascending')
    t.toggleSort('n'); expect(t.ariaSort('n')).toBe('descending')
    t.toggleSort('n'); expect(t.ariaSort('n')).toBe('none'); expect(ids(t)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })
  it('sorts numbers numerically, with nil values last in BOTH directions', () => {
    const t = mk(data, 99)
    t.toggleSort('n'); expect(ids(t)).toEqual([6, 3, 1, 7, 2, 5, 4])
    t.toggleSort('n'); expect(ids(t)).toEqual([2, 5, 7, 1, 3, 6, 4])
  })
  it('is stable: equal keys keep their original order', () => {
    const t = mk(data, 99); t.toggleSort('n'); t.toggleSort('n') // desc: 10,10 tie (ids 2 and 5)
    expect(ids(t).slice(0, 2)).toEqual([2, 5])
  })
  it('multi-sort uses earlier columns first', () => {
    const t = mk(data, 99)
    t.toggleSort('name'); t.toggleSort('n', true)
    expect(ids(t).filter((i) => i === 2 || i === 6)).toEqual([6, 2]) // both "alpha": n 1 before 10
  })
  it('a plain click replaces multi-sort; non-sortable and unknown columns are ignored', () => {
    const t = mk(data, 99)
    t.toggleSort('name'); t.toggleSort('n', true); t.toggleSort('name')
    expect(t.sort.value).toEqual([{ key: 'name', dir: 'desc' }])
    t.toggleSort('id'); t.toggleSort('nope')
    expect(t.sort.value).toEqual([{ key: 'name', dir: 'desc' }])
  })
  it('does not mutate the source array', () => {
    const src = [...data]; const t = mk(src, 99); t.toggleSort('name')
    expect(src.map((r) => r.id)).toEqual(data.map((r) => r.id))
  })
})

describe('filtering and paging', () => {
  it('global search is case-insensitive across columns and resets to page 1', async () => {
    const t = mk(data, 2)
    t.setPage(3); t.search.value = 'ALPHA'; await nextTick()
    expect(t.totalRows.value).toBe(2); expect(t.page.value).toBe(1)
  })
  it('per-column filters combine with the global search', () => {
    const t = mk(data, 99)
    t.columnFilters.name = 'a'; t.search.value = '10'
    expect(ids(t)).toEqual([2]) // name has "a" and some cell contains "10": alpha/10 (echo has no "a")
  })
  it('pages, clamps out-of-range requests and reports pageCount', () => {
    const t = mk(data, 3)
    expect(t.pageCount.value).toBe(3); t.setPage(99); expect(t.page.value).toBe(3); expect(ids(t)).toEqual([7])
    t.setPage(-5); expect(t.page.value).toBe(1); t.setPage(NaN); expect(t.page.value).toBe(1)
  })
  it('an empty result still has one page and no rows', () => {
    const t = mk(data, 3); t.search.value = 'zzzz'
    expect(t.pageCount.value).toBe(1); expect(t.rows.value).toEqual([])
  })
  it('page shrinks back when the data shrinks under it', async () => {
    const src = ref([...data]); const t = useTable(src, cols, { rowId: (r) => r.id, pageSize: 3 })
    t.setPage(3); src.value = src.value.slice(0, 4); await nextTick()
    expect(t.page.value).toBe(2)
  })
  it('rejects a bad pageSize', () => {
    expect(() => mk(data, 0)).toThrow(); expect(() => mk(data, 1.5)).toThrow()
  })
})

describe('selection', () => {
  it('survives paging and filtering, and select-all-on-page only affects the visible page', async () => {
    const t = mk(data, 3)
    t.toggleAllOnPage(); expect([...t.selected.value].sort()).toEqual([1, 2, 3]); expect(t.allOnPageSelected.value).toBe(true)
    t.setPage(2); expect(t.allOnPageSelected.value).toBe(false)
    t.toggleRow(4); expect(t.someOnPageSelected.value).toBe(true)
    t.search.value = 'alpha'; await nextTick()
    expect(t.selected.value.size).toBe(4) // still selected though filtered out of view
    t.clearSelection(); expect(t.selected.value.size).toBe(0)
  })
  it('toggleAllOnPage twice deselects the page', () => {
    const t = mk(data, 3); t.toggleAllOnPage(); t.toggleAllOnPage(); expect(t.selected.value.size).toBe(0)
  })
  it('drops selections for rows removed from the data', async () => {
    const src = ref([...data]); const t = useTable(src, cols, { rowId: (r) => r.id, pageSize: 99 })
    t.toggleRow(2); t.toggleRow(3)
    src.value = src.value.filter((r) => r.id !== 2); await nextTick()
    expect([...t.selected.value]).toEqual([3])
  })
})

describe('accessibility helpers and the renderless component', () => {
  it('headerProps expose aria-sort and sort on Enter/Space (Shift = multi)', () => {
    const t = mk(data, 99); const p = t.headerProps('name')
    expect(p['aria-sort']).toBe('none')
    let prevented = false
    p.onKeydown({ key: 'Enter', shiftKey: false, preventDefault: () => (prevented = true) } as unknown as KeyboardEvent)
    expect(prevented).toBe(true); expect(t.ariaSort('name')).toBe('ascending')
    p.onKeydown({ key: 'x', shiftKey: false, preventDefault() {} } as unknown as KeyboardEvent)
    expect(t.ariaSort('name')).toBe('ascending')
    expect(t.headerProps('id').tabindex).toBeUndefined()
  })
  it('renders only what the slot returns and escapes hostile text', async () => {
    const hostile: R[] = [{ id: 1, name: '<img src=x onerror=alert(1)>', n: 1 }]
    const w = mount(HeadlessTable as any, {
      props: { data: hostile, columns: cols, options: { rowId: (r: R) => r.id } },
      slots: { default: `<template #default="t"><p v-for="r in t.rows.value" :key="r.id" class="cell">{{ r.name }}</p></template>` },
    })
    expect(w.findAll('.cell')).toHaveLength(1)
    expect(w.find('img').exists()).toBe(false)
    expect(w.text()).toContain('<img src=x onerror=alert(1)>')
  })
  it('reacts when the data prop changes', async () => {
    const w = mount(HeadlessTable as any, {
      props: { data: data.slice(0, 2), columns: cols, options: { rowId: (r: R) => r.id } },
      slots: { default: `<template #default="t"><i class="n">{{ t.totalRows.value }}</i></template>` },
    })
    expect(w.find('.n').text()).toBe('2')
    await (w as any).setProps({ data })
    expect(w.find('.n').text()).toBe('7')
  })
})
