# FlowGate

A tiny `useStateMachine` hook on top of `useReducer`. The machine is **data** (`{ state: { on: { EVENT: 'next' } } }`), the transition is a **pure function**, and events that are not allowed in the current state are silently ignored (that is the guard).

```
idle --SUBMIT--> submitting --RESOLVE--> success --RESET--> idle
                     |                                
                     +--REJECT--> error --RETRY--> submitting
                                    +--RESET--> idle
```

## What is in it
- `src/lib/machine.ts`: `transition`, `validEvents`, `validateConfig` (typos in targets throw at mount), `useStateMachine(config, initial, { onEnter })`.
- `onEnter[state](send)` runs when a state is entered and may return a cleanup that runs when it is left or on unmount. `SubmitFlow` uses that to abort the in-flight request, so a late response cannot move a machine that has already left `submitting`.
- `src/components/SubmitFlow.tsx`: the demo plus a debug panel listing the events valid right now.

## Run
```
npm ci
npm test        # 22 vitest tests
npm run build   # tsc --noEmit + vite build
npm run dev
```

## Verified
- 22 tests pass (pure transitions incl. an exhaustive state×event sweep, inherited names like `toString`, config validation, hook behaviour, entry/cleanup, abort on unmount, retry re-entering the same state). `tsc` and `vite build` pass.
- 6 hand-made mutants (no own-property guard, `??` guard, effect not keyed on state, no cleanup, no target validation, unstable `send`) were all caught.

## Not verified / honest notes
- Not tested in a real browser, only jsdom.
- A first version of one test asserted "a rejected event does not re-render". That is false: React may call the component function once more for a no-op reducer result. What holds, and is now tested, is that state is unchanged and effects do not re-run.
- This is a flat machine: no nested/parallel states, no context data. For that, use XState.
