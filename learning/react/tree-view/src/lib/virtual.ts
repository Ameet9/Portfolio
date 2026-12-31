export interface WindowInput {
  scrollTop: number
  viewportHeight: number
  rowHeight: number
  total: number
  overscan?: number
}
export interface WindowOut {
  start: number // first rendered row index (inclusive)
  end: number // last rendered row index (exclusive)
  totalHeight: number
  scrollTop: number // clamped
}

/** Which rows to render. scrollTop is clamped to the real scroll range (collapsing can shrink the list under the scrollbar). */
export function computeWindow({ scrollTop, viewportHeight, rowHeight, total, overscan = 5 }: WindowInput): WindowOut {
  if (rowHeight <= 0) throw new Error('rowHeight must be > 0')
  const totalHeight = total * rowHeight
  const maxScroll = Math.max(0, totalHeight - viewportHeight)
  const st = Math.min(Math.max(0, scrollTop), maxScroll)
  const first = Math.floor(st / rowHeight)
  const visible = Math.ceil(viewportHeight / rowHeight) + 1 // +1: a partially visible row at the bottom edge
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(total, first + visible + overscan),
    totalHeight,
    scrollTop: st,
  }
}

/** scrollTop that makes row `index` fully visible with the least movement. */
export function scrollTopToReveal(index: number, current: number, viewportHeight: number, rowHeight: number): number {
  const top = index * rowHeight
  const bottom = top + rowHeight
  if (top < current) return top
  if (bottom > current + viewportHeight) return bottom - viewportHeight
  return current
}

/**
 * Keep the same row at the same place on screen after the row list changes (expand/collapse above or at the anchor).
 * `offset` = anchor row top minus scrollTop, measured BEFORE the change. Returns the new scrollTop (>= 0), or the old one
 * if the anchor row no longer exists.
 */
export function anchorScrollTop(rowIds: readonly string[], anchorId: string, offset: number, rowHeight: number, oldScrollTop: number): number {
  const idx = rowIds.indexOf(anchorId)
  return idx < 0 ? oldScrollTop : Math.max(0, idx * rowHeight - offset)
}
