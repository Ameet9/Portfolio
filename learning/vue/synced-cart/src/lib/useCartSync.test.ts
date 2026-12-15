import { afterEach, describe, expect, it } from 'vitest'
import { addItem, removeItem, sanitizeItems, setQty, totalCents } from './cart'
import { isNewer, useCartSync } from './useCartSync'

const kb = { id: 'kb', name: 'Keyboard', priceCents: 8900 }
const ms = { id: 'ms', name: 'Mouse', priceCents: 3450 }

describe('cart logic', () => {
  it('adds, increments, sets qty, removes', () => {
    let c = addItem([], kb)
    c = addItem(c, kb)
    expect(c).toEqual([{ ...kb, qty: 2 }])
    c = setQty(addItem(c, ms), 'ms', 3)
    expect(totalCents(c)).toBe(8900 * 2 + 3450 * 3)
    expect(setQty(c, 'ms', 0).map((i) => i.id)).toEqual(['kb'])
    expect(removeItem(c, 'kb').map((i) => i.id)).toEqual(['ms'])
  })
  it('caps qty and ignores NaN / unknown ids', () => {
    expect(setQty([{ ...kb, qty: 1 }], 'kb', 500)[0].qty).toBe(99)
    const c = [{ ...kb, qty: 1 }]
    expect(setQty(c, "kb", NaN)).toEqual(c)
    expect(setQty(c, 'zz', 5)).toEqual(c)
  })
  it('sanitizes hostile input', () => {
    const bad = [null, 5, { id: 'a' }, { id: 'a', name: 'x', priceCents: -1, qty: 1 }, { id: 'b', name: 'x', priceCents: 1.5, qty: 1 },
      { id: 'c', name: 'x', priceCents: 1, qty: 0 }, { id: 'd', name: 'x', priceCents: 1, qty: 2 }, { id: 'd', name: 'dup', priceCents: 1, qty: 2 }]
    expect(sanitizeItems(bad)).toEqual([{ id: 'd', name: 'x', priceCents: 1, qty: 2 }])
    expect(sanitizeItems('nope')).toEqual([])
  })
})

class MemStorage {
  m = new Map<string, string>()
  getItem(k: string) { return this.m.get(k) ?? null }
  setItem(k: string, v: string) { this.m.set(k, v) }
}

const open: Array<ReturnType<typeof useCartSync>> = []
const tab = (id: string, storage = new MemStorage(), chan = 'test-chan') => {
  const t = useCartSync({ storage, channel: new BroadcastChannel(chan), tabId: id })
  open.push(t)
  return t
}
const tick = () => new Promise((r) => setTimeout(r, 30))
afterEach(() => { open.splice(0).forEach((t) => t.close()) })

describe('cross-tab sync (real BroadcastChannel)', () => {
  it('propagates a change to the other tab and marks it remote', async () => {
    const a = tab('A'), b = tab('B')
    a.add(kb)
    await tick()
    expect(b.state.items).toEqual([{ ...kb, qty: 1 }])
    expect(b.lastRemoteAt.value).not.toBeNull()
    expect(a.lastRemoteAt.value).toBeNull()   // the originator never flags its own change
  })

  it('does not echo: a received update is not re-broadcast (no loop)', async () => {
    const a = tab('A'), b = tab('B')
    a.add(kb)
    await tick()
    await tick()
    expect(a.state.version).toBe(1)           // would climb if B re-broadcast and A re-applied
    expect(b.state.version).toBe(1)
  })

  it('stays consistent through a back-and-forth', async () => {
    const a = tab('A'), b = tab('B')
    a.add(kb); await tick()
    b.add(ms); await tick()
    a.setQty('kb', 3); await tick()
    expect(a.state.items).toEqual(b.state.items)
    expect(totalCents([...a.state.items])).toBe(8900 * 3 + 3450)
    b.remove('ms'); await tick()
    expect(a.state.items.map((i) => i.id)).toEqual(['kb'])
  })

  it('a tab opened later loads current state from storage', async () => {
    const storage = new MemStorage()
    const a = tab('A', storage)
    a.add(kb); a.add(kb)
    const late = tab('C', storage)
    expect(late.state.items).toEqual([{ ...kb, qty: 2 }])
    expect(late.state.version).toBe(2)
  })

  it('ignores stale and malformed messages', async () => {
    const a = tab('A'), b = tab('B')
    a.add(kb); a.add(ms); await tick()
    const raw = new BroadcastChannel('test-chan')
    raw.postMessage({ items: [], version: 1, origin: 'Z' })              // older than B's v2
    raw.postMessage({ items: 'garbage', version: 'x' })                  // malformed
    raw.postMessage(null)
    await tick()
    raw.close()
    expect(b.state.items.length).toBe(2)
  })

  it('survives corrupt storage', () => {
    const s = new MemStorage(); s.setItem('synced-cart:v1', '{not json')
    expect(tab('A', s).state.items).toEqual([])
  })
})

describe('isNewer', () => {
  it('orders by version then origin so all tabs pick the same winner', () => {
    const d = (version: number, origin: string) => ({ items: [], version, origin })
    expect(isNewer(d(2, 'A'), d(1, 'Z'))).toBe(true)
    expect(isNewer(d(1, 'Z'), d(2, 'A'))).toBe(false)
    expect(isNewer(d(1, 'B'), d(1, 'A'))).toBe(true)
    expect(isNewer(d(1, 'A'), d(1, 'B'))).toBe(false)
    expect(isNewer(d(1, 'A'), d(1, 'A'))).toBe(false)
  })
})
