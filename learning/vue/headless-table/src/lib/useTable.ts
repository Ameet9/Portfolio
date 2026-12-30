import { computed, reactive, ref, unref, watch, type MaybeRef } from 'vue'

export type SortDir = 'asc' | 'desc'
export interface Column<T> {
  key: string
  label: string
  /** Value used for sorting and filtering. Defaults to row[key]. */
  accessor?: (row: T) => unknown
  sortable?: boolean
}
export interface SortState { key: string; dir: SortDir }
export interface TableOptions<T> {
  rowId: (row: T) => string | number
  pageSize?: number
  initialSort?: SortState[]
}

const isNil = (v: unknown) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))

/** Nil values compare as "last" in both directions; numbers numerically; dates by time; else locale string. */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime()
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * Headless table state: sorting (multi-column, stable), global + per-column
 * filtering, pagination, and row selection that survives paging and filtering.
 * It renders nothing; callers bind the returned state and prop helpers to any markup.
 */
export function useTable<T>(data: MaybeRef<T[]>, columns: Column<T>[], options: TableOptions<T>) {
  if (options.pageSize !== undefined && (!Number.isInteger(options.pageSize) || options.pageSize < 1))
    throw new Error('pageSize must be a positive integer')

  const colByKey = new Map(columns.map((c) => [c.key, c]))
  const valueOf = (row: T, key: string) => {
    const c = colByKey.get(key)
    return c?.accessor ? c.accessor(row) : (row as Record<string, unknown>)[key]
  }

  const sort = ref<SortState[]>((options.initialSort ?? []).filter((s) => colByKey.has(s.key)))
  const search = ref('')
  const columnFilters = reactive<Record<string, string>>({})
  const page = ref(1)
  const pageSize = ref(options.pageSize ?? 10)
  const selected = ref(new Set<string | number>())

  const filtered = computed(() => {
    const q = search.value.trim().toLowerCase()
    const active = Object.entries(columnFilters).filter(([, v]) => v.trim() !== '')
    return unref(data).filter((row) => {
      if (q && !columns.some((c) => String(valueOf(row, c.key) ?? '').toLowerCase().includes(q))) return false
      return active.every(([k, v]) => String(valueOf(row, k) ?? '').toLowerCase().includes(v.trim().toLowerCase()))
    })
  })

  const sorted = computed(() => {
    const keys = sort.value
    if (!keys.length) return filtered.value
    return filtered.value
      .map((row, i) => ({ row, i }))
      .sort((x, y) => {
        for (const { key, dir } of keys) {
          const a = valueOf(x.row, key), b = valueOf(y.row, key)
          const an = isNil(a), bn = isNil(b)
          if (an || bn) { if (an && bn) continue; return an ? 1 : -1 } // nil last, whatever the direction
          const c = compareValues(a, b)
          if (c !== 0) return dir === 'asc' ? c : -c
        }
        return x.i - y.i // stable: ties keep the original order
      })
      .map((x) => x.row)
  })

  const totalRows = computed(() => sorted.value.length)
  const pageCount = computed(() => Math.max(1, Math.ceil(totalRows.value / pageSize.value)))
  const rows = computed(() => sorted.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

  // Keep page valid when filtering or data shrink the result set.
  watch([pageCount], () => { if (page.value > pageCount.value) page.value = pageCount.value })
  watch([search, () => ({ ...columnFilters })], () => { page.value = 1 })

  // Drop selections for rows that no longer exist in the data.
  watch(() => unref(data), (d) => {
    const ids = new Set(d.map(options.rowId))
    const next = new Set([...selected.value].filter((id) => ids.has(id)))
    if (next.size !== selected.value.size) selected.value = next
  })

  function toggleSort(key: string, multi = false) {
    const c = colByKey.get(key)
    if (!c || c.sortable === false) return
    const cur = sort.value.find((s) => s.key === key)
    const rest = multi ? sort.value.filter((s) => s.key !== key) : []
    if (!cur) sort.value = [...rest, { key, dir: 'asc' }]
    else if (cur.dir === 'asc') sort.value = [...rest, { key, dir: 'desc' }]
    else sort.value = rest // third click clears this column
  }
  function ariaSort(key: string): 'ascending' | 'descending' | 'none' {
    const s = sort.value.find((x) => x.key === key)
    return !s ? 'none' : s.dir === 'asc' ? 'ascending' : 'descending'
  }
  function setPage(p: number) { page.value = Math.min(Math.max(1, Math.trunc(p) || 1), pageCount.value) }
  function setPageSize(n: number) {
    if (!Number.isInteger(n) || n < 1) return
    pageSize.value = n; page.value = 1
  }

  const pageIds = computed(() => rows.value.map(options.rowId))
  const allOnPageSelected = computed(() => pageIds.value.length > 0 && pageIds.value.every((id) => selected.value.has(id)))
  const someOnPageSelected = computed(() => !allOnPageSelected.value && pageIds.value.some((id) => selected.value.has(id)))
  function toggleRow(id: string | number) {
    const next = new Set(selected.value)
    next.has(id) ? next.delete(id) : next.add(id)
    selected.value = next
  }
  function toggleAllOnPage() {
    const next = new Set(selected.value)
    const all = allOnPageSelected.value
    for (const id of pageIds.value) all ? next.delete(id) : next.add(id)
    selected.value = next
  }
  const clearSelection = () => { selected.value = new Set() }

  /** Spread onto a <th>: role, aria-sort, keyboard + click sorting (Shift for multi-sort). */
  function headerProps(key: string) {
    const sortable = colByKey.get(key)?.sortable !== false
    return {
      'aria-sort': ariaSort(key),
      tabindex: sortable ? 0 : undefined,
      onClick: (e: MouseEvent) => toggleSort(key, e.shiftKey),
      onKeydown: (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSort(key, e.shiftKey) }
      },
    }
  }

  return {
    columns, rows, totalRows, page, pageSize, pageCount, sort, search, columnFilters,
    selected, allOnPageSelected, someOnPageSelected,
    toggleSort, ariaSort, setPage, setPageSize, toggleRow, toggleAllOnPage, clearSelection, headerProps,
    valueOf,
  }
}
