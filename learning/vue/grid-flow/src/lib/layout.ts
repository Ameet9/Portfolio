/** Pure layout maths. No DOM and no Vue, so every rule here is unit-tested. */

export interface Widget {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export const GRID = 20
export const MIN_WIDTH = 100
export const MIN_HEIGHT = 80

export type Pointer = { x: number; y: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))

export const snap = (value: number, grid = GRID): number => Math.round(value / grid) * grid

/**
 * One drag or resize gesture. Positions are computed from the gesture's START state plus the total
 * pointer delta (not incrementally), so rounding and clamping can never drift during a drag.
 */
export class DragSession {
  constructor(
    readonly mode: 'move' | 'resize',
    private readonly start: Widget,
    private readonly origin: Pointer,
  ) {}

  update(p: Pointer, containerWidth: number): Widget {
    const dx = p.x - this.origin.x
    const dy = p.y - this.origin.y
    const s = this.start
    if (this.mode === 'move') {
      return { ...s, x: clamp(s.x + dx, 0, containerWidth - s.width), y: Math.max(0, s.y + dy) }
    }
    return {
      ...s,
      width: clamp(s.width + dx, MIN_WIDTH, containerWidth - s.x),
      height: Math.max(MIN_HEIGHT, s.height + dy),
    }
  }
}

/** Snap a finished widget to the grid without letting it leave the container or collapse. */
export function snapWidget(w: Widget, containerWidth: number, grid = GRID): Widget {
  const width = clamp(snap(w.width, grid), MIN_WIDTH, containerWidth)
  const height = Math.max(MIN_HEIGHT, snap(w.height, grid))
  return {
    ...w,
    width,
    height,
    x: clamp(snap(w.x, grid), 0, containerWidth - width),
    y: Math.max(0, snap(w.y, grid)),
  }
}

/**
 * Pull widgets back inside a shrunken container. Mutating the stored layout is lossy (widgets do
 * not spring back when the container grows again); a production grid would keep the intended
 * layout and derive a clamped one for display.
 */
export function clampToContainer(widgets: Widget[], containerWidth: number): Widget[] {
  if (containerWidth <= 0) return widgets
  return widgets.map((w) => {
    const width = Math.min(w.width, containerWidth)
    const x = clamp(w.x, 0, containerWidth - width)
    return x === w.x && width === w.width ? w : { ...w, x, width }
  })
}

/** Keyboard alternative to dragging: arrows move by one grid step, Shift+arrows resize. */
export function keyboardStep(w: Widget, key: string, shift: boolean, containerWidth: number, grid = GRID): Widget | null {
  const delta: Record<string, Pointer> = {
    ArrowLeft: { x: -grid, y: 0 },
    ArrowRight: { x: grid, y: 0 },
    ArrowUp: { x: 0, y: -grid },
    ArrowDown: { x: 0, y: grid },
  }
  const d = delta[key]
  if (!d) return null
  const session = new DragSession(shift ? 'resize' : 'move', w, { x: 0, y: 0 })
  return snapWidget(session.update(d, containerWidth), containerWidth, grid)
}

export function isWidget(v: unknown): v is Widget {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return typeof o.id === 'string' && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(o[k]))
}

export const DEFAULT_WIDGETS: Widget[] = [
  { id: 'w1', x: 0, y: 0, width: 240, height: 140 },
  { id: 'w2', x: 260, y: 0, width: 240, height: 140 },
  { id: 'w3', x: 0, y: 160, width: 500, height: 120 },
]
