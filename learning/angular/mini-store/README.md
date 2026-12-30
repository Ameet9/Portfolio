# MiniStore: signal-based state management from scratch (Angular 18)

A Redux/NgRx-style store built from `signal`, `computed` and `effect`, with no state library. The demo is a todo list with filters, persistence and undo/redo.

```bash
npm install
npm start
npm test            # Karma + headless Chrome, 18 tests
npx ng build
```

## The mapping
| Redux/NgRx idea | Here (`todo.store.ts`) |
|---|---|
| Single store | one `signal<TodoState>`; outside the store it is only visible as `asReadonly()`, so components can call actions but can't write state |
| Actions | `addTodo`, `toggleTodo`, `removeTodo`, `setFilter`, `clearCompleted`, `undo`, `redo` |
| Reducer | the pure function passed to `update(name, reducer)`, the *only* place state is written |
| Immutability | every change returns new objects (`[...todos, x]`, `{ ...s, filter }`), and untouched items keep their references |
| Selectors | `computed`: `visibleTodos`, `remaining`, `completed`, `canUndo`. They are memoized and recompute only when what they read changes |
| Effects | `effect()` persists to storage and logs the last action. They react to state and never change it |
| No-op detection | a reducer returning the *same object* means "nothing to do": no history entry, no effect run, no re-render |

Components (`components.ts`) are `OnPush` and just read signals in templates. There is no `ChangeDetectorRef`, no `async` pipe and no unsubscribing.

## Decisions worth explaining
- **Storage and the log sink are `InjectionToken`s with factories**, not constructor default arguments. A default argument that DI can't resolve broke the task-board app at runtime, which unit tests missed.
- **Persisted data is untrusted** (anyone can edit localStorage). `parseState` checks the shape, text length, filter name and id uniqueness, and ignores the data if anything is off. Todo text is rendered with `{{ }}` and never as HTML.
- **History is capped** at 50 steps. A new action discards the redo branch. History is not persisted.

## Verified (run)
- 18 Karma tests pass: actions and validation, immutability and structural sharing, memoization (a probe `computed` runs once, not again after an unrelated filter change), effect batching (two updates cause one save), restore, 8 kinds of corrupt storage, undo/redo, and DOM binding through the real components.
- Mutation check: removing the no-op guard in `update()` fails a test.
- `ng build` OK. Real headless Chrome against the build: added 3 todos and toggled one, reloaded and the state came back from localStorage, hostile stored text rendered as text (0 `<img>` elements), and corrupt storage gave an empty list. The only console message was a 404 (probably the favicon, not checked).

## Signals vs RxJS for state
Signals are synchronous and pull-based: reading `store.remaining()` always gives the current value, and dependencies are tracked automatically. RxJS Observables are push-based streams that need subscription and cleanup, and they are better for async flows (debounce, retry, websockets). Use signals for state and RxJS for event streams, and bridge them with `toSignal`/`toObservable`.

## What you give up vs NgRx
Redux DevTools and time-travel tooling, a middleware and meta-reducer ecosystem, entity adapters, and the shared conventions new team members already know. For a larger app, split this into per-feature stores, or move to NgRx `signalStore` when you need the tooling.

## Limits
- One store with one reducer. No action objects or action log beyond `lastAction`.
- Undo stores full state snapshots (fine at 500 items, wasteful for large state).
- Persistence is last-writer-wins and not synchronized across tabs.
- Effects run on Angular's schedule, so the save is batched at the next flush, not synchronous.
