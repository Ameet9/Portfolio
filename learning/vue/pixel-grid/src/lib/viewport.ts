export interface GridInput {
  scrollTop: number
  scrollLeft: number
  viewportWidth: number
  viewportHeight: number
  rowHeight: number
  colWidth: number
  rows: number
  cols: number
  overscan?: number
}

export interface GridWindow {
  rowStart: number
  rowEnd: number // exclusive
  colStart: number
  colEnd: number // exclusive
  totalWidth: number
  totalHeight: number
  scrollTop: number // clamped to the real scroll range
  scrollLeft: number
}

/** One axis: which items intersect [scroll, scroll+viewport), plus `overscan` extra items on both sides. */
export function axisWindow(scroll: number, viewport: number, size: number, count: number, overscan: number): { start: number; end: number; scroll: number } {
  if (!(size > 0)) throw new Error('cell size must be > 0')
  const total = count * size
  const clamped = Math.min(Math.max(0, scroll), Math.max(0, total - viewport))
  const first = Math.floor(clamped / size)
  const last = Math.ceil((clamped + viewport) / size) // exclusive
  return { start: Math.max(0, first - overscan), end: Math.min(count, last + overscan), scroll: clamped }
}

export function computeGridWindow(i: GridInput): GridWindow {
  const overscan = i.overscan ?? 2
  const r = axisWindow(i.scrollTop, i.viewportHeight, i.rowHeight, i.rows, overscan)
  const c = axisWindow(i.scrollLeft, i.viewportWidth, i.colWidth, i.cols, overscan)
  return {
    rowStart: r.start, rowEnd: r.end, colStart: c.start, colEnd: c.end,
    totalHeight: i.rows * i.rowHeight, totalWidth: i.cols * i.colWidth,
    scrollTop: r.scroll, scrollLeft: c.scroll,
  }
}

/** Deterministic dummy data so tests (and the demo) don't depend on randomness. */
export function cellValue(row: number, col: number): string {
  return `${row}:${col}`
}
