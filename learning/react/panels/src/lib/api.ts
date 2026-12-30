export type WidgetId = 'revenue' | 'users' | 'orders' | 'health'

export const WIDGET_IDS: WidgetId[] = ['revenue', 'users', 'orders', 'health']

export interface Behaviour {
  delayMs: number
  fail: boolean
}
export type BehaviourMap = Partial<Record<WidgetId, Partial<Behaviour>>>

const BASE_DELAY: Record<WidgetId, number> = { revenue: 600, users: 900, orders: 1400, health: 400 }
const FAIL_RATE = 0.15

export interface WidgetData {
  revenue: { total: number; change: number }
  users: { active: number }
  orders: { id: string; amount: number }[]
  health: { status: 'ok' | 'degraded'; latencyMs: number }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Mocked API: random jitter and a random chance of failure, both overridable per widget (for tests and ?fail= / ?slow=). */
export async function fetchWidget<K extends WidgetId>(
  id: K,
  overrides: BehaviourMap = {},
  rnd: () => number = Math.random,
): Promise<WidgetData[K]> {
  const o: Partial<Behaviour> = overrides[id] ?? {}
  const delay = o.delayMs ?? BASE_DELAY[id] + Math.round(rnd() * 300)
  const fail = o.fail ?? rnd() < FAIL_RATE
  await sleep(delay)
  if (fail) throw new Error(`${id} service unavailable`)
  const data: WidgetData = {
    revenue: { total: 128_450, change: 4.2 },
    users: { active: 1_284 },
    orders: [
      { id: 'A-1001', amount: 42 },
      { id: 'A-1002', amount: 19.5 },
      { id: 'A-1003', amount: 230 },
    ],
    health: { status: 'ok', latencyMs: 87 },
  }
  return data[id]
}

/** Parse ?fail=orders,health&slow=users:5000 into overrides. Unknown names are ignored (the URL is untrusted input). */
export function behaviourFromQuery(search: string): BehaviourMap {
  const q = new URLSearchParams(search)
  const out: BehaviourMap = {}
  const known = (s: string): s is WidgetId => (WIDGET_IDS as string[]).includes(s)
  for (const name of (q.get('fail') ?? '').split(',')) if (known(name)) out[name] = { ...out[name], fail: true }
  for (const part of (q.get('slow') ?? '').split(',')) {
    const [name, ms] = part.split(':')
    const n = Number(ms)
    if (known(name) && Number.isFinite(n) && n >= 0 && n <= 60_000) out[name] = { ...out[name], delayMs: n, fail: out[name]?.fail ?? false }
  }
  for (const id of WIDGET_IDS) if (out[id] && out[id]!.fail === undefined) out[id]!.fail = false
  return out
}
