import { computed } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { AppComponent } from './app.component'
import { TodoFooterComponent, TodoListComponent } from './components'
import { HISTORY_LIMIT, MAX_TEXT, MAX_TODOS, parseState } from './todo.model'
import { LOG_SINK, STATE_STORAGE, StateStorage, TodoStore } from './todo.store'

class MemoryStorage implements StateStorage {
  saves: string[] = []
  constructor(public stored: string | null = null) {}
  load() { return this.stored }
  save(raw: string) { this.saves.push(raw); this.stored = raw }
}

function setup(stored: string | null = null) {
  const storage = new MemoryStorage(stored)
  const logs: string[] = []
  TestBed.configureTestingModule({ providers: [{ provide: STATE_STORAGE, useValue: storage }, { provide: LOG_SINK, useValue: (e: string) => logs.push(e) }] })
  return { store: TestBed.inject(TodoStore), storage, logs }
}
const texts = (s: TodoStore) => s.todos().map((t) => t.text)

describe('actions and immutable updates', () => {
  it('adds todos with sequential ids and trims/collapses whitespace', () => {
    const { store } = setup()
    expect(store.addTodo('  write   tests ')).toBeTrue()
    store.addTodo('ship')
    expect(store.todos().map((t) => [t.id, t.text])).toEqual([[1, 'write tests'], [2, 'ship']])
  })
  it('rejects empty, oversized and non-string input, and caps the list', () => {
    const { store } = setup()
    expect(store.addTodo('   ')).toBeFalse()
    expect(store.addTodo('x'.repeat(MAX_TEXT + 1))).toBeFalse()
    expect(store.addTodo(null as unknown as string)).toBeFalse()
    for (let i = 0; i < MAX_TODOS; i++) store.addTodo('t' + i)
    expect(store.addTodo('one too many')).toBeFalse()
    expect(store.todos().length).toBe(MAX_TODOS)
  })
  it('never mutates the previous state: every change yields new references', () => {
    const { store } = setup()
    store.addTodo('a'); store.addTodo('b')
    const before = store.state(); const beforeTodos = before.todos; const beforeFirst = before.todos[0]
    store.toggleTodo(2)
    expect(store.state()).not.toBe(before)
    expect(store.todos()).not.toBe(beforeTodos)
    expect(store.todos()[0]).toBe(beforeFirst)                       // untouched item is shared (structural sharing)
    expect(beforeTodos[1].done).toBeFalse()                          // the old snapshot is intact
    expect(Object.isFrozen(before)).toBeFalse()                      // (we rely on discipline + readonly types, not freezing)
  })
  it('toggle, remove, filter and clearCompleted', () => {
    const { store } = setup()
    ;['a', 'b', 'c'].forEach((t) => store.addTodo(t))
    store.toggleTodo(1); store.toggleTodo(3)
    expect([store.remaining(), store.completed()]).toEqual([1, 2])
    store.setFilter('done'); expect(texts(store)).toEqual(['a', 'b', 'c']); expect(store.visibleTodos().map((t) => t.text)).toEqual(['a', 'c'])
    store.setFilter('active'); expect(store.visibleTodos().map((t) => t.text)).toEqual(['b'])
    store.clearCompleted(); expect(texts(store)).toEqual(['b'])
    store.removeTodo(2); expect(store.todos()).toEqual([])
  })
  it('unknown ids and no-op actions change nothing, and leave no history entry', () => {
    const { store } = setup()
    store.addTodo('a')
    const s = store.state()
    store.toggleTodo(99); store.removeTodo(99); store.setFilter('all'); store.clearCompleted()
    expect(store.state()).toBe(s)
    store.undo()                                                     // only the addTodo is undoable
    expect(store.todos()).toEqual([]); expect(store.canUndo()).toBeFalse()
  })
})

describe('selectors (computed) are memoized', () => {
  it('visibleTodos keeps its identity until something it reads changes', () => {
    const { store } = setup()
    store.addTodo('a')
    const v1 = store.visibleTodos()
    expect(store.visibleTodos()).toBe(v1)                            // same array, not recomputed
    store.setFilter('all')                                           // no-op
    expect(store.visibleTodos()).toBe(v1)
    store.addTodo('b')
    expect(store.visibleTodos()).not.toBe(v1)
  })
  it('only recomputes dependants: remaining() does not re-run when the filter changes', () => {
    const { store } = setup()
    store.addTodo('a')
    let runs = 0
    const probe = computed(() => { runs++; return store.remaining() })
    probe(); probe(); expect(runs).toBe(1)
    store.setFilter('done'); probe(); expect(runs).toBe(1)           // unrelated state change
    store.toggleTodo(1); probe(); expect(runs).toBe(2)
  })
})

describe('effects: persistence and logging', () => {
  it('persists after a change (effect flush), not on every read', () => {
    const { store, storage } = setup()
    TestBed.flushEffects()
    const base = storage.saves.length
    store.addTodo('a'); store.addTodo('b')
    TestBed.flushEffects()
    expect(storage.saves.length).toBe(base + 1)                      // batched: two updates, one save
    expect(JSON.parse(storage.stored!).todos.length).toBe(2)
  })
  it('logs the last action', () => {
    const { store, logs } = setup()
    store.addTodo('a'); TestBed.flushEffects()
    expect(logs[logs.length - 1]).toBe('[store] addTodo -> 1 left of 1')
  })
  it('restores a saved state on startup', () => {
    const { store } = setup(JSON.stringify({ todos: [{ id: 5, text: 'saved', done: true }], filter: 'done', nextId: 1 }))
    expect(texts(store)).toEqual(['saved']); expect(store.filter()).toBe('done')
    store.addTodo('new'); expect(store.todos()[1].id).toBe(6)         // nextId recomputed from the data, no collision
  })
  it('ignores corrupt or malicious persisted data instead of crashing', () => {
    for (const bad of ['{not json', 'null', '[]', '{"todos":"x","filter":"all"}',
      '{"todos":[{"id":1,"text":"a","done":false},{"id":1,"text":"dup","done":false}],"filter":"all"}',
      '{"todos":[{"id":1,"text":"","done":false}],"filter":"all"}', '{"todos":[],"filter":"hax"}',
      '{"todos":[{"id":"1","text":"a","done":false}],"filter":"all"}']) {
      expect(parseState(bad)).withContext(bad).toBeNull()
    }
    TestBed.resetTestingModule()
    const { store } = setup('{broken')
    expect(store.todos()).toEqual([])
  })
})

describe('undo / redo', () => {
  it('walks back and forward through states', () => {
    const { store } = setup()
    store.addTodo('a'); store.addTodo('b'); store.toggleTodo(1)
    store.undo(); expect(store.todos()[0].done).toBeFalse()
    store.undo(); expect(texts(store)).toEqual(['a'])
    store.redo(); expect(texts(store)).toEqual(['a', 'b'])
    store.redo(); expect(store.todos()[0].done).toBeTrue()
    expect(store.canRedo()).toBeFalse()
  })
  it('a new action discards the redo branch', () => {
    const { store } = setup()
    store.addTodo('a'); store.addTodo('b')
    store.undo(); expect(store.canRedo()).toBeTrue()
    store.addTodo('c'); expect(store.canRedo()).toBeFalse()
    expect(texts(store)).toEqual(['a', 'c'])
  })
  it('keeps at most HISTORY_LIMIT steps', () => {
    const { store } = setup()
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) store.addTodo('t' + i)
    let n = 0
    while (store.canUndo()) { store.undo(); n++ }
    expect(n).toBe(HISTORY_LIMIT)
  })
  it('undo/redo on empty history do nothing', () => {
    const { store } = setup()
    store.undo(); store.redo(); expect(store.lastAction()).toBe('@@init')
  })
})

describe('components bind to signals directly', () => {
  function mount() {
    const ctx = setup()
    const f = TestBed.createComponent(AppComponent)
    f.detectChanges()
    return { ...ctx, f, el: f.nativeElement as HTMLElement }
  }
  const type = (el: HTMLElement, v: string, f?: { detectChanges(): void }) => {
    const input = el.querySelector('input[name=text]') as HTMLInputElement
    input.value = v; input.dispatchEvent(new Event('input'))
    f?.detectChanges()                                              // a real browser renders between keystroke and submit
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  }
  it('add via the form, toggle, filter, counts and undo are all reflected in the DOM', () => {
    const { f, el, store } = mount()
    type(el, 'buy milk', f); type(el, 'walk dog', f); f.detectChanges()
    expect(el.querySelectorAll('li:not(.empty)').length).toBe(2)
    expect((el.querySelector('input[name=text]') as HTMLInputElement).value).toBe('')
    ;(el.querySelector('li input[type=checkbox]') as HTMLInputElement).click(); f.detectChanges()
    expect(el.querySelector('.count')!.textContent).toContain('1 left, 1 done')
    const done = Array.from(el.querySelectorAll('nav button')).find((b) => b.textContent!.trim() === 'done') as HTMLButtonElement
    done.click(); f.detectChanges()
    expect(el.querySelectorAll('li:not(.empty)').length).toBe(1)
    expect(done.getAttribute('aria-pressed')).toBe('true')
    store.setFilter('all'); f.detectChanges()
    const undo = Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.trim() === 'Undo') as HTMLButtonElement
    undo.click(); f.detectChanges()                                  // undoes the filter change
    expect(el.querySelector('.last')!.textContent).toContain('undo')
  })
  it('a rejected (empty) submit keeps the draft and adds nothing', () => {
    const { f, el, store } = mount()
    type(el, '   ', f); f.detectChanges()
    expect(store.todos().length).toBe(0)
  })
  it('OnPush components still update from signals alone', () => {
    const { f, store } = mount()
    store.addTodo('late addition'); f.detectChanges()
    const list = f.debugElement.query(By.directive(TodoListComponent))
    expect((list.nativeElement as HTMLElement).textContent).toContain('late addition')
    expect((f.debugElement.query(By.directive(TodoFooterComponent)).nativeElement as HTMLElement).textContent).toContain('1 left')
  })
})
