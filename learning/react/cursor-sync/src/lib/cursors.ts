export interface Cursor { id: string; name: string; color: string; x: number; y: number; seen: number; idle: boolean }
export type CursorMap = Record<string, Cursor>

export type ServerMessage =
  | { type: 'hello'; id: string; name: string; color: string; peers: { id: string; name: string; color: string; x: number; y: number }[] }
  | { type: 'join'; id: string; name: string; color: string }
  | { type: 'cursor'; id: string; x: number; y: number }
  | { type: 'leave'; id: string }

const isStr = (v: unknown, max = 64): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const isUnit = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)

/** Parse and validate a server frame. The browser must not trust the relay blindly. */
export function parseServerMessage(text: unknown): ServerMessage | null {
  if (typeof text !== 'string' || text.length > 20_000) return null
  let m: any
  try { m = JSON.parse(text) } catch { return null }
  if (!m || typeof m !== 'object') return null
  switch (m.type) {
    case 'cursor':
      return isStr(m.id) && isUnit(m.x) && isUnit(m.y) ? { type: 'cursor', id: m.id, x: clamp01(m.x), y: clamp01(m.y) } : null
    case 'join':
      return isStr(m.id) && isStr(m.name, 20) && isColor(m.color) ? { type: 'join', id: m.id, name: m.name, color: m.color } : null
    case 'leave':
      return isStr(m.id) ? { type: 'leave', id: m.id } : null
    case 'hello': {
      if (!isStr(m.id) || !isStr(m.name, 20) || !isColor(m.color) || !Array.isArray(m.peers)) return null
      const peers = m.peers.slice(0, 200).filter((p: any) => p && isStr(p.id) && isStr(p.name, 20) && isColor(p.color) && isUnit(p.x) && isUnit(p.y))
        .map((p: any) => ({ id: p.id, name: p.name, color: p.color, x: clamp01(p.x), y: clamp01(p.y) }))
      return { type: 'hello', id: m.id, name: m.name, color: m.color, peers }
    }
    default: return null
  }
}

export function applyMessage(state: CursorMap, msg: ServerMessage, now: number, selfId: string | null): CursorMap {
  switch (msg.type) {
    case 'hello': {
      const next: CursorMap = {}
      for (const p of msg.peers) if (p.id !== msg.id) next[p.id] = { ...p, seen: now, idle: false }
      return next
    }
    case 'join': {
      if (msg.id === selfId) return state
      const old = state[msg.id]
      const pos = old ? { x: old.x, y: old.y } : { x: 0.5, y: 0.5 }
      return { ...state, [msg.id]: { ...pos, id: msg.id, name: msg.name, color: msg.color, seen: now, idle: false } }
    }
    case 'cursor': {
      if (msg.id === selfId) return state
      const old = state[msg.id]
      if (!old) return state // a move from someone we never saw join: ignore rather than invent a name
      return { ...state, [msg.id]: { ...old, x: msg.x, y: msg.y, seen: now, idle: false } }
    }
    case 'leave': {
      if (!(msg.id in state)) return state
      const { [msg.id]: _gone, ...rest } = state
      return rest
    }
  }
}

/** Flag cursors silent for more than `ttl` ms as idle. Peers are NOT deleted: only a `leave` (or a closed
 * connection) removes them, so a peer who pauses and moves again is still known. Returns the same object
 * when nothing changed so React can skip the update. */
export function markIdle(state: CursorMap, now: number, ttl: number): CursorMap {
  let changed = false
  const next: CursorMap = {}
  for (const [id, c] of Object.entries(state)) {
    const idle = now - c.seen > ttl
    if (idle !== c.idle) changed = true
    next[id] = idle === c.idle ? c : { ...c, idle }
  }
  return changed ? next : state
}

/** At most one call per `interval`; the most recent value is always delivered (trailing edge). */
export function throttleLatest<A extends unknown[]>(fn: (...a: A) => void, interval: number) {
  let last = -Infinity, timer: ReturnType<typeof setTimeout> | null = null, pending: A | null = null
  const fire = (a: A) => { last = Date.now(); fn(...a) }
  const t = (...a: A) => {
    const wait = interval - (Date.now() - last)
    if (wait <= 0) { if (timer) { clearTimeout(timer); timer = null } pending = null; fire(a); return }
    pending = a
    if (!timer) timer = setTimeout(() => { timer = null; if (pending) { const p = pending; pending = null; fire(p) } }, wait)
  }
  t.cancel = () => { if (timer) clearTimeout(timer); timer = null; pending = null }
  return t
}

/** Exponential backoff with full jitter, capped. attempt starts at 0. */
export function backoffDelay(attempt: number, base = 500, cap = 15_000, rand = Math.random): number {
  return Math.floor(rand() * Math.min(cap, base * 2 ** attempt))
}
