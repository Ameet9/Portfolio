/** Pure cart logic: no Vue, no DOM, no sync. Prices are integer cents. */
export interface Product { id: string; name: string; priceCents: number }
export interface CartItem extends Product { qty: number }

export const MAX_QTY = 99

export function addItem(items: readonly CartItem[], p: Product): CartItem[] {
  const found = items.find((i) => i.id === p.id)
  if (!found) return [...items, { ...p, qty: 1 }]
  return items.map((i) => (i.id === p.id ? { ...i, qty: Math.min(MAX_QTY, i.qty + 1) } : i))
}

/** qty <= 0 removes the line. Unknown ids are ignored. */
export function setQty(items: readonly CartItem[], id: string, qty: number): CartItem[] {
  if (!Number.isFinite(qty)) return [...items]
  const q = Math.min(MAX_QTY, Math.floor(qty))
  return q <= 0 ? items.filter((i) => i.id !== id) : items.map((i) => (i.id === id ? { ...i, qty: q } : i))
}

export const removeItem = (items: readonly CartItem[], id: string): CartItem[] => items.filter((i) => i.id !== id)

export const totalCents = (items: readonly CartItem[]): number => items.reduce((s, i) => s + i.priceCents * i.qty, 0)

export const formatCents = (c: number): string => `$${(c / 100).toFixed(2)}`

/** Storage and other tabs are untrusted input: keep only well-formed lines. */
export function sanitizeItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: CartItem[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const { id, name, priceCents, qty } = r as Record<string, unknown>
    if (typeof id !== 'string' || typeof name !== 'string' || seen.has(id)) continue
    if (!Number.isInteger(priceCents) || (priceCents as number) < 0) continue
    if (!Number.isInteger(qty) || (qty as number) < 1 || (qty as number) > MAX_QTY) continue
    seen.add(id)
    out.push({ id, name, priceCents: priceCents as number, qty: qty as number })
  }
  return out
}
