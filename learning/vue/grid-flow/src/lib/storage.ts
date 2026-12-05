import { DEFAULT_WIDGETS, MIN_HEIGHT, MIN_WIDTH, Widget, isWidget } from './layout'

export const STORAGE_KEY = 'grid-flow.layout.v1'

/** Debounce: collapse a burst of calls into one trailing call. */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const wrapped = (...args: A) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), ms)
  }
  /** Run a pending call now (used on unmount so the last drag is not lost). */
  wrapped.flush = (...args: A) => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    fn(...args)
  }
  wrapped.cancel = () => {
    clearTimeout(timer)
    timer = undefined
  }
  return wrapped
}

/** Storage is user-editable input: validate shape, clamp sizes, drop duplicate ids. */
export function parseWidgets(raw: string | null): Widget[] | null {
  if (raw === null) return null
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!Array.isArray(data)) return null
  const seen = new Set<string>()
  const out: Widget[] = []
  for (const item of data) {
    if (!isWidget(item) || seen.has(item.id)) continue
    seen.add(item.id)
    out.push({
      id: item.id,
      x: Math.max(0, item.x),
      y: Math.max(0, item.y),
      width: Math.max(MIN_WIDTH, item.width),
      height: Math.max(MIN_HEIGHT, item.height),
    })
  }
  return out
}

export function loadWidgets(storage: Pick<Storage, 'getItem'> = localStorage): Widget[] {
  try {
    return parseWidgets(storage.getItem(STORAGE_KEY)) ?? structuredClone(DEFAULT_WIDGETS)
  } catch {
    return structuredClone(DEFAULT_WIDGETS) // storage blocked
  }
}

export function saveWidgets(widgets: Widget[], storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(widgets))
  } catch {
    /* quota exceeded or blocked: the UI keeps working, it just will not persist */
  }
}
