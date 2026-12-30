export interface WindowInput { scrollTop: number; viewportHeight: number; rowHeight: number; count: number; overscan: number }
export interface WindowOutput { start: number; end: number; totalHeight: number }   // rows [start, end) are rendered

/** Which rows must exist in the DOM. Pure function: the whole algorithm, testable without React. */
export function computeWindow({ scrollTop, viewportHeight, rowHeight, count, overscan }: WindowInput): WindowOutput {
  if (!(rowHeight > 0) || !Number.isFinite(rowHeight)) throw new Error('rowHeight must be a positive number')
  if (count < 0 || !Number.isInteger(count)) throw new Error('count must be a non-negative integer')
  const totalHeight = count * rowHeight
  if (count === 0 || viewportHeight <= 0) return { start: 0, end: 0, totalHeight }
  const top = Math.min(Math.max(0, scrollTop), Math.max(0, totalHeight - viewportHeight))   // elastic/overscroll values must not escape
  const first = Math.floor(top / rowHeight)
  const last = Math.ceil((top + viewportHeight) / rowHeight)                                   // exclusive
  const o = Math.max(0, Math.floor(overscan))
  return { start: Math.max(0, first - o), end: Math.min(count, last + o), totalHeight }
}

/** Scroll position that puts row `index` at the top (clamped), e.g. for "jump to". */
export function scrollTopForIndex(index: number, rowHeight: number, count: number, viewportHeight: number): number {
  const max = Math.max(0, count * rowHeight - viewportHeight)
  return Math.min(Math.max(0, index) * rowHeight, max)
}
