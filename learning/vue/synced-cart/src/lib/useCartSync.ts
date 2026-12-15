import { reactive, readonly, ref } from 'vue'
import { addItem, CartItem, Product, removeItem, sanitizeItems, setQty } from './cart'

export interface CartDoc { items: CartItem[]; version: number; origin: string }

export interface SyncDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'>
  channel: Pick<BroadcastChannel, 'postMessage' | 'close' | 'onmessage'>
  tabId: string
  storageKey?: string
}

/** Should `incoming` replace `local`? Higher version wins; ties broken by tab id so every
 *  tab picks the same winner. This is what stops a stale localStorage copy or a delayed
 *  message from overwriting newer state. */
export function isNewer(incoming: CartDoc, local: CartDoc): boolean {
  return incoming.version > local.version || (incoming.version === local.version && incoming.origin > local.origin)
}

function parseDoc(raw: unknown): CartDoc | null {
  if (!raw || typeof raw !== 'object') return null
  const { items, version, origin } = raw as Record<string, unknown>
  if (!Number.isInteger(version) || (version as number) < 0 || typeof origin !== 'string') return null
  return { items: sanitizeItems(items), version: version as number, origin }
}

/**
 * Sync plumbing, kept apart from cart logic. No feedback loop BY CONSTRUCTION: only local
 * actions call commit() (persist + broadcast); applying a remote doc just assigns state and
 * never goes through commit(), so nothing re-broadcasts. (A watch()-based design needs an
 * "applying remote" flag and flush:'sync' to get the same guarantee.)
 */
export function useCartSync(deps: SyncDeps) {
  const key = deps.storageKey ?? 'synced-cart:v1'
  const state = reactive<CartDoc>({ items: [], version: 0, origin: deps.tabId })
  const lastRemoteAt = ref<number | null>(null)

  try {
    const stored = parseDoc(JSON.parse(deps.storage.getItem(key) ?? 'null'))
    if (stored) Object.assign(state, stored)
  } catch { /* corrupt storage: start empty */ }

  const snapshot = (): CartDoc => ({ items: state.items.map((i) => ({ ...i })), version: state.version, origin: state.origin })

  function commit(items: CartItem[]): void {
    state.items = items
    state.version += 1
    state.origin = deps.tabId
    const doc = snapshot()
    try { deps.storage.setItem(key, JSON.stringify(doc)) } catch { /* quota/private mode: sync still works */ }
    deps.channel.postMessage(doc)
  }

  deps.channel.onmessage = (ev: MessageEvent) => {
    const doc = parseDoc(ev.data)
    if (!doc || doc.origin === deps.tabId || !isNewer(doc, state)) return
    state.items = doc.items
    state.version = doc.version
    state.origin = doc.origin
    lastRemoteAt.value = Date.now()
  }

  return {
    state: readonly(state),
    lastRemoteAt: readonly(lastRemoteAt),
    add: (p: Product) => commit(addItem(state.items, p)),
    setQty: (id: string, qty: number) => commit(setQty(state.items, id, qty)),
    remove: (id: string) => commit(removeItem(state.items, id)),
    close: () => deps.channel.close(),
  }
}

export function browserDeps(): SyncDeps {
  return {
    storage: localStorage,
    channel: new BroadcastChannel('cart-channel'),
    tabId: crypto.randomUUID(),
  }
}
