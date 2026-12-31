/** Pure reorder helpers: no DOM, no React. */

export function move<T>(items: readonly T[], from: number, to: number): T[] {
  const n = items.length
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= n || to < 0 || to >= n) {
    throw new RangeError(`move(${from} -> ${to}) out of range for length ${n}`)
  }
  const copy = items.slice()
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item as T)
  return copy
}

/**
 * Where should a dragged item land, given the pointer's Y and the vertical midpoints of the OTHER items
 * (in their current order, dragged item excluded)? Returns the index in the final list.
 */
export function dropIndex(pointerY: number, otherMidpoints: readonly number[]): number {
  let i = 0
  while (i < otherMidpoints.length && pointerY > (otherMidpoints[i] as number)) i++
  return i
}

export type DragState =
  | { mode: 'idle' }
  | { mode: 'dragging'; id: string; from: number; over: number }

export type DragAction =
  | { type: 'lift'; id: string; index: number }
  | { type: 'over'; index: number; length: number }
  | { type: 'nudge'; delta: -1 | 1; length: number }
  | { type: 'drop' }
  | { type: 'cancel' }

export function dragReducer(s: DragState, a: DragAction): DragState {
  switch (a.type) {
    case 'lift':
      return { mode: 'dragging', id: a.id, from: a.index, over: a.index }
    case 'over':
      if (s.mode !== 'dragging') return s
      return { ...s, over: Math.min(Math.max(0, a.index), a.length - 1) }
    case 'nudge':
      if (s.mode !== 'dragging') return s
      return { ...s, over: Math.min(Math.max(0, s.over + a.delta), a.length - 1) }
    case 'drop':
    case 'cancel':
      return { mode: 'idle' }
  }
}
