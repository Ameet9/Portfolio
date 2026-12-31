import { useReducer, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { dragReducer, dropIndex, move } from './lib/reorder'

export interface Item { id: string; label: string }
interface Props { items: Item[]; onChange: (next: Item[]) => void }

/**
 * Drag-and-drop list without a library. Pointer: grab the handle, drag, release.
 * Keyboard: focus an item, Space lifts, ArrowUp/Down moves, Space drops, Escape cancels.
 * A polite live region announces each step for screen readers.
 */
export function SortableList({ items, onChange }: Props) {
  const [drag, dispatch] = useReducer(dragReducer, { mode: 'idle' })
  const [announce, setAnnounce] = useState('')
  const refs = useRef<Record<string, HTMLLIElement | null>>({})

  const preview = drag.mode === 'dragging' ? move(items, drag.from, drag.over) : items

  function finish(commit: boolean) {
    if (drag.mode !== 'dragging') return
    if (commit && drag.over !== drag.from) onChange(move(items, drag.from, drag.over))
    setAnnounce(commit ? `Dropped at position ${drag.over + 1} of ${items.length}` : 'Reorder cancelled')
    dispatch({ type: commit ? 'drop' : 'cancel' })
  }

  function onPointerDown(e: PointerEvent, id: string, index: number) {
    if (e.button !== 0) return
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    dispatch({ type: 'lift', id, index })
  }

  function onPointerMove(e: PointerEvent) {
    if (drag.mode !== 'dragging') return
    const others = items.filter((i) => i.id !== drag.id)
    const mids = others.map((i) => {
      const r = refs.current[i.id]?.getBoundingClientRect()
      return r ? r.top + r.height / 2 : 0
    })
    dispatch({ type: 'over', index: dropIndex(e.clientY, mids), length: items.length })
  }

  function onKeyDown(e: KeyboardEvent, id: string, index: number) {
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault()
      if (drag.mode === 'idle') {
        dispatch({ type: 'lift', id, index })
        setAnnounce(`Picked up ${items[index]!.label}, position ${index + 1} of ${items.length}`)
      } else finish(true)
    } else if (drag.mode === 'dragging') {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        const delta = e.key === 'ArrowUp' ? -1 : 1
        const next = Math.min(Math.max(0, drag.over + delta), items.length - 1)
        dispatch({ type: 'nudge', delta, length: items.length })
        setAnnounce(`Position ${next + 1} of ${items.length}`)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        finish(false)
      }
    }
  }

  return (
    <div>
      <ul role="list" aria-label="Sortable list" onPointerMove={onPointerMove} onPointerUp={() => finish(true)} onPointerCancel={() => finish(false)}>
        {preview.map((item) => {
          const index = items.findIndex((i) => i.id === item.id)
          const lifted = drag.mode === 'dragging' && drag.id === item.id
          return (
            <li
              key={item.id}
              ref={(el) => { refs.current[item.id] = el }}
              data-testid={`item-${item.id}`}
              tabIndex={0}
              aria-grabbed={lifted}
              data-lifted={lifted || undefined}
              onKeyDown={(e) => onKeyDown(e, item.id, index)}
            >
              <span data-handle onPointerDown={(e) => onPointerDown(e, item.id, index)} aria-hidden="true">⠿</span> {item.label}
            </li>
          )
        })}
      </ul>
      <div role="status" aria-live="polite" data-testid="live">{announce}</div>
    </div>
  )
}
