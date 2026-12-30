import { useRef, useSyncExternalStore } from 'react'

export type Listener = () => void
export type Updater<T> = Partial<T> | ((state: T) => Partial<T>)
/** `set` is what middleware wraps: it receives the already-resolved partial. */
export type SetFn<T> = (partial: Partial<T>) => void
export type Middleware<T> = (set: SetFn<T>, get: () => T) => SetFn<T>

export interface Store<T extends object> {
  getState: () => T
  setState: (u: Updater<T>) => void
  subscribe: (l: Listener) => () => void
}

/**
 * A minimal external store for useSyncExternalStore.
 *  - State is immutable: every real change produces a NEW object, so `getState()` is a stable snapshot.
 *  - A setState that changes nothing (every key Object.is-equal) neither replaces state nor notifies.
 *  - Middleware wrap `set` (first in the array = outermost), e.g. logging, persistence.
 */
export function createStore<T extends object>(initial: T, middleware: Middleware<T>[] = []): Store<T> {
  let state = initial
  const listeners = new Set<Listener>()
  const get = () => state

  const core: SetFn<T> = (partial) => {
    const changed = (Object.keys(partial) as (keyof T)[]).some((k) => !Object.is(state[k], partial[k]))
    if (!changed) return
    state = { ...state, ...partial }
    for (const l of [...listeners]) l()           // copy: a listener may unsubscribe (or subscribe) while we iterate
  }
  const set = middleware.reduceRight((next, mw) => mw(next, get), core)

  return {
    getState: get,
    setState: (u) => set(typeof u === 'function' ? u(state) : u),
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l) } },
  }
}

export function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) &&
    Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/**
 * Subscribe a component to a SLICE of the store. Re-renders only when the selected value changes (per `isEqual`).
 * Selectors that build new objects ({a, b}) would make useSyncExternalStore see a "new" snapshot each call and loop
 * forever; so we memoise per state object and keep the previous selection when `isEqual` says it did not change.
 */
export function useStore<T extends object, S>(store: Store<T>, selector: (s: T) => S, isEqual: (a: S, b: S) => boolean = Object.is): S {
  const cache = useRef<{ state: T; selector: (s: T) => S; selection: S; dirty: boolean } | null>(null)
  // A new selector function (an inline arrow, or a different key) is evaluated ONCE against the current state; after
  // that the snapshot stays stable until the store changes, so inline selectors cannot loop.
  if (cache.current && cache.current.selector !== selector) { cache.current.selector = selector; cache.current.dirty = true }
  const getSnapshot = () => {
    const state = store.getState()
    const prev = cache.current
    if (prev && !prev.dirty && prev.state === state) return prev.selection
    const next = selector(state)
    const selection = prev && isEqual(prev.selection, next) ? prev.selection : next
    cache.current = { state, selector, selection, dirty: false }
    return selection
  }
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot)
}

// ── middleware ────────────────────────────────────────────────────────────────
export const logger = <T extends object>(log: (entry: { prev: T; partial: Partial<T>; next: T }) => void): Middleware<T> =>
  (set, get) => (partial) => { const prev = get(); set(partial); log({ prev, partial, next: get() }) }

/** Persist chosen keys. Reads defensively: corrupt or foreign JSON is ignored, never trusted. */
export function loadPersisted<T extends object>(storage: Pick<Storage, 'getItem'>, key: string, allow: (keyof T)[]): Partial<T> {
  try {
    const raw = storage.getItem(key)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const out: Partial<T> = {}
    for (const k of allow) if (Object.prototype.hasOwnProperty.call(parsed, k)) out[k] = (parsed as T)[k]
    return out
  } catch { return {} }
}
export const persist = <T extends object>(storage: Pick<Storage, 'setItem'>, key: string, keys: (keyof T)[]): Middleware<T> =>
  (set, get) => (partial) => {
    set(partial)
    const s = get(), out: Partial<T> = {}
    for (const k of keys) out[k] = s[k]
    try { storage.setItem(key, JSON.stringify(out)) } catch { /* quota / private mode: persistence is best effort */ }
  }
