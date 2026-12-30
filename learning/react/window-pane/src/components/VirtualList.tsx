import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { computeWindow } from '../lib/windowing'

interface Props<T> {
  items: readonly T[]
  rowHeight: number
  height: number
  overscan?: number
  renderRow: (item: T, index: number) => ReactNode
  /** instrumentation: how many times the scroll handler caused a state update */
  onRender?: (info: { start: number; end: number }) => void
}

export function VirtualList<T>({ items, rowHeight, height, overscan = 5, renderRow, onRender }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const raf = useRef<number | null>(null)
  const latest = useRef(0)

  // Scroll fires many times per frame. Remember the newest value, but update React state at most once per animation frame.
  const onScroll = useCallback(() => {
    latest.current = ref.current?.scrollTop ?? 0
    if (raf.current !== null) return
    raf.current = requestAnimationFrame(() => { raf.current = null; setScrollTop(latest.current) })
  }, [])
  useEffect(() => () => { if (raf.current !== null) cancelAnimationFrame(raf.current) }, [])

  const { start, end, totalHeight } = computeWindow({ scrollTop, viewportHeight: height, rowHeight, count: items.length, overscan })
  useEffect(() => { onRender?.({ start, end }) })

  const rows: ReactNode[] = []
  for (let i = start; i < end; i++) {
    rows.push(<div key={i} role="listitem" data-index={i} style={{ position: 'absolute', top: i * rowHeight, height: rowHeight, left: 0, right: 0 }}>{renderRow(items[i], i)}</div>)
  }
  return (
    <div ref={ref} onScroll={onScroll} role="list" aria-rowcount={items.length} data-testid="viewport" style={{ height, overflowY: 'auto', position: 'relative', border: '1px solid #ccc' }}>
      <div style={{ height: totalHeight, position: 'relative' }}>{rows}</div>
    </div>
  )
}

export const Row = memo(function Row({ name, id }: { name: string; id: number }) {
  return <span>#{id} {name}</span>
})

/** The "before": renders every row. Used only to show the cost. */
export function NaiveList<T>({ items, rowHeight, height, renderRow }: Pick<Props<T>, 'items' | 'rowHeight' | 'height' | 'renderRow'>) {
  return (
    <div role="list" style={{ height, overflowY: 'auto', border: '1px solid #ccc' }}>
      {items.map((it, i) => <div key={i} role="listitem" style={{ height: rowHeight }}>{renderRow(it, i)}</div>)}
    </div>
  )
}
