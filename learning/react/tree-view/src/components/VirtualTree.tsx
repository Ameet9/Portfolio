import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { TreeNode } from '../lib/tree'
import { useTreeState } from '../lib/useTreeState'
import { anchorScrollTop, computeWindow, scrollTopToReveal } from '../lib/virtual'

interface Props {
  tree: TreeNode[]
  height?: number
  rowHeight?: number
  overscan?: number
  initiallyExpanded?: Iterable<string>
}

export function VirtualTree({ tree, height = 400, rowHeight = 24, overscan = 5, initiallyExpanded }: Props) {
  const state = useTreeState(tree, initiallyExpanded)
  const { rows } = state
  const box = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [active, setActive] = useState<string | null>(null)
  const anchor = useRef<{ id: string; offset: number } | null>(null)

  const win = computeWindow({ scrollTop, viewportHeight: height, rowHeight, total: rows.length, overscan })

  // After the row list changed: keep the anchor row where it was on screen (no jump), and sync the real scrollTop if it was clamped.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    let target = win.scrollTop
    if (anchor.current) {
      target = Math.min(anchorScrollTop(rows.map((r) => r.id), anchor.current.id, anchor.current.offset, rowHeight, scrollTop), Math.max(0, rows.length * rowHeight - height))
      anchor.current = null
    }
    if (Math.abs(el.scrollTop - target) > 0.5) el.scrollTop = target
    if (Math.abs(target - scrollTop) > 0.5) setScrollTop(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows])

  const remember = (id: string) => {
    const idx = rows.findIndex((r) => r.id === id)
    if (idx >= 0) anchor.current = { id, offset: idx * rowHeight - (box.current?.scrollTop ?? scrollTop) }
  }
  const toggle = (id: string) => { remember(id); state.toggle(id) }

  const moveTo = (idx: number) => {
    const i = Math.max(0, Math.min(rows.length - 1, idx))
    if (!rows[i]) return
    setActive(rows[i].id)
    const el = box.current
    if (el) { const t = scrollTopToReveal(i, el.scrollTop, height, rowHeight); if (t !== el.scrollTop) { el.scrollTop = t; setScrollTop(t) } }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!rows.length) return
    const i = Math.max(0, rows.findIndex((r) => r.id === active))
    const cur = rows[i]
    switch (e.key) {
      case 'ArrowDown': moveTo(i + 1); break
      case 'ArrowUp': moveTo(i - 1); break
      case 'Home': moveTo(0); break
      case 'End': moveTo(rows.length - 1); break
      case 'ArrowRight': if (cur.isFolder && !cur.expanded) { remember(cur.id); state.expand(cur.id) } else if (cur.expanded) moveTo(i + 1); break
      case 'ArrowLeft':
        if (cur.expanded) { remember(cur.id); state.collapse(cur.id) }
        else if (cur.parentId) moveTo(rows.findIndex((r) => r.id === cur.parentId))
        break
      case 'Enter': case ' ': if (cur.isFolder) toggle(cur.id); break
      default: return
    }
    e.preventDefault()
  }

  return (
    <div
      ref={box}
      role="tree"
      tabIndex={0}
      aria-activedescendant={active ? `tv-${active}` : undefined}
      aria-label="File explorer"
      data-testid="tree"
      style={{ height, overflow: 'auto', position: 'relative' }}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      onKeyDown={onKeyDown}
    >
      <div style={{ height: win.totalHeight, position: 'relative' }}>
        {rows.slice(win.start, win.end).map((r, k) => {
          const index = win.start + k
          return (
            <div
              key={r.id}
              id={`tv-${r.id}`}
              role="treeitem"
              aria-level={r.depth + 1}
              aria-posinset={r.posInSet}
              aria-setsize={r.setSize}
              aria-expanded={r.isFolder ? r.expanded : undefined}
              aria-selected={active === r.id}
              className={'row' + (active === r.id ? ' active' : '')}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, height: rowHeight, transform: `translateY(${index * rowHeight}px)`, paddingLeft: r.depth * 16 }}
              onClick={() => { setActive(r.id); if (r.isFolder) toggle(r.id) }}
            >
              {r.isFolder ? (r.expanded ? '▾ 📂' : '▸ 📁') : '📄'} {r.node.name}
            </div>
          )
        })}
      </div>
    </div>
  )
}
