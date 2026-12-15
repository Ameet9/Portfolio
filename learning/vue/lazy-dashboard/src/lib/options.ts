/** Demo knobs, read from the URL: ?revenue=800&orders=1500&stats=2500 (ms) and ?fail=orders,stats */
export type WidgetName = 'revenue' | 'orders' | 'stats'
export interface Options {
  delays: Record<WidgetName, number>
  fail: ReadonlySet<WidgetName>
}

export const DEFAULTS: Record<WidgetName, number> = { revenue: 800, orders: 1500, stats: 2500 }
const NAMES = Object.keys(DEFAULTS) as WidgetName[]
const MAX_DELAY_MS = 30_000

export function parseOptions(search: string): Options {
  const q = new URLSearchParams(search)
  const delays = { ...DEFAULTS }
  for (const n of NAMES) {
    const raw = q.get(n)
    if (raw === null || !/^\d{1,5}$/.test(raw)) continue          // ignore junk instead of trusting it
    delays[n] = Math.min(Number(raw), MAX_DELAY_MS)
  }
  const fail = new Set(
    (q.get('fail') ?? '').split(',').map((s) => s.trim()).filter((s): s is WidgetName => (NAMES as string[]).includes(s)),
  )
  return { delays, fail }
}

let current: Options | null = null
export function getOptions(): Options {
  return (current ??= parseOptions(typeof location === 'undefined' ? '' : location.search))
}
export function setOptions(o: Options | null): void { current = o }     // tests, and "retry after fixing"
