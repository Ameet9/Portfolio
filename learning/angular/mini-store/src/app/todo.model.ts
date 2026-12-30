export type Filter = 'all' | 'active' | 'done'
export const FILTERS: readonly Filter[] = ['all', 'active', 'done']

export interface Todo {
  readonly id: number
  readonly text: string
  readonly done: boolean
}

export interface TodoState {
  readonly todos: readonly Todo[]
  readonly filter: Filter
  readonly nextId: number
}

export const MAX_TEXT = 200
export const MAX_TODOS = 500
export const HISTORY_LIMIT = 50

export const initialState = (): TodoState => ({ todos: [], filter: 'all', nextId: 1 })

/** Persisted data is untrusted input (anyone can edit localStorage): validate shape, drop garbage. */
export function parseState(raw: string | null): TodoState | null {
  if (!raw) return null
  try {
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null) return null
    const o = v as Record<string, unknown>
    if (!Array.isArray(o['todos']) || !FILTERS.includes(o['filter'] as Filter)) return null
    const todos: Todo[] = []
    let maxId = 0
    for (const t of o['todos'].slice(0, MAX_TODOS)) {
      if (typeof t !== 'object' || t === null) return null
      const { id, text, done } = t as Record<string, unknown>
      if (!Number.isInteger(id) || (id as number) < 1 || typeof text !== 'string' || typeof done !== 'boolean') return null
      if (text.length === 0 || text.length > MAX_TEXT) return null
      todos.push({ id: id as number, text, done })
      maxId = Math.max(maxId, id as number)
    }
    if (new Set(todos.map((t) => t.id)).size !== todos.length) return null
    return { todos, filter: o['filter'] as Filter, nextId: maxId + 1 }
  } catch {
    return null
  }
}
