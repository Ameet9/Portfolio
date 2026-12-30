import { Injectable, InjectionToken, computed, effect, inject, signal } from '@angular/core'
import { Filter, HISTORY_LIMIT, MAX_TEXT, MAX_TODOS, Todo, TodoState, initialState, parseState } from './todo.model'

/** Where state is persisted. A token (not a default constructor argument) so DI can resolve it and tests can swap it. */
export interface StateStorage {
  load(): string | null
  save(raw: string): void
}
export const STATE_STORAGE = new InjectionToken<StateStorage>('STATE_STORAGE', {
  providedIn: 'root',
  factory: () => ({
    load: () => { try { return localStorage.getItem('mini-store:v1') } catch { return null } },
    save: (raw) => { try { localStorage.setItem('mini-store:v1', raw) } catch { /* quota or private mode: state just isn't saved */ } },
  }),
})

export const LOG_SINK = new InjectionToken<(entry: string) => void>('LOG_SINK', {
  providedIn: 'root',
  factory: () => (entry) => console.debug(entry),
})

/**
 * A Redux/NgRx-style store from three signal primitives:
 *   signal   = the single source of truth (state)
 *   computed = memoized selectors (recompute only when the state they read changes)
 *   effect   = side effects (persist, log) kept OUT of the state-update code
 * Every change goes through `update()`, which is the only place state is written.
 */
@Injectable({ providedIn: 'root' })
export class TodoStore {
  private readonly storage = inject(STATE_STORAGE)
  private readonly log = inject(LOG_SINK)

  private readonly _state = signal<TodoState>(parseState(this.storage.load()) ?? initialState())
  private readonly _past = signal<readonly TodoState[]>([])
  private readonly _future = signal<readonly TodoState[]>([])
  private readonly _lastAction = signal<string>('@@init')

  /** Read-only outside the store: components cannot mutate state, they can only call actions. */
  readonly state = this._state.asReadonly()
  readonly lastAction = this._lastAction.asReadonly()

  // ---- selectors (memoized) ----
  readonly todos = computed(() => this._state().todos)
  readonly filter = computed(() => this._state().filter)
  readonly visibleTodos = computed(() => {
    const { todos, filter } = this._state()
    return filter === 'all' ? todos : todos.filter((t) => (filter === 'done') === t.done)
  })
  readonly remaining = computed(() => this.todos().filter((t) => !t.done).length)
  readonly completed = computed(() => this.todos().length - this.remaining())
  readonly canUndo = computed(() => this._past().length > 0)
  readonly canRedo = computed(() => this._future().length > 0)

  constructor() {
    // effects: react to state, never change it
    effect(() => this.storage.save(JSON.stringify(this._state())))
    effect(() => this.log(`[store] ${this._lastAction()} -> ${this.remaining()} left of ${this.todos().length}`))
  }

  // ---- actions ----
  addTodo(text: string): boolean {
    const clean = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : ''
    if (!clean || clean.length > MAX_TEXT || this.todos().length >= MAX_TODOS) return false
    this.update('addTodo', (s) => ({ ...s, todos: [...s.todos, { id: s.nextId, text: clean, done: false }], nextId: s.nextId + 1 }))
    return true
  }

  toggleTodo(id: number): void {
    this.update('toggleTodo', (s) => this.mapTodo(s, id, (t) => ({ ...t, done: !t.done })))
  }

  removeTodo(id: number): void {
    this.update('removeTodo', (s) => (s.todos.some((t) => t.id === id) ? { ...s, todos: s.todos.filter((t) => t.id !== id) } : s))
  }

  setFilter(filter: Filter): void {
    this.update('setFilter', (s) => (s.filter === filter ? s : { ...s, filter }))
  }

  clearCompleted(): void {
    this.update('clearCompleted', (s) => (s.todos.some((t) => t.done) ? { ...s, todos: s.todos.filter((t) => !t.done) } : s))
  }

  undo(): void {
    const past = this._past()
    if (!past.length) return
    this._future.update((f) => [this._state(), ...f])
    this._state.set(past[past.length - 1])
    this._past.set(past.slice(0, -1))
    this._lastAction.set('undo')
  }

  redo(): void {
    const future = this._future()
    if (!future.length) return
    this._past.update((p) => [...p, this._state()].slice(-HISTORY_LIMIT))
    this._state.set(future[0])
    this._future.set(future.slice(1))
    this._lastAction.set('redo')
  }

  // ---- the only writer ----
  /** `reducer` must be pure and return a NEW object when something changed, or the SAME object for "nothing to do". */
  private update(action: string, reducer: (s: TodoState) => TodoState): void {
    const prev = this._state()
    const next = reducer(prev)
    if (next === prev) return                         // no-op: no history entry, no effects, no re-render
    this._past.update((p) => [...p, prev].slice(-HISTORY_LIMIT))
    this._future.set([])                              // a new action invalidates the redo branch
    this._state.set(next)
    this._lastAction.set(action)
  }

  private mapTodo(s: TodoState, id: number, fn: (t: Todo) => Todo): TodoState {
    return s.todos.some((t) => t.id === id) ? { ...s, todos: s.todos.map((t) => (t.id === id ? fn(t) : t)) } : s
  }
}
