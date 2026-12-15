# useForm: a form hook built from scratch (React + TypeScript)

Field values, per-field sync validation, touched / dirty tracking, and **debounced async validation with stale-response protection**, driving a signup form.

```bash
npm install
npm test         # 12 tests (vitest + jsdom + fake timers)
npm run build    # tsc + vite build
npm run dev      # try usernames: alex, admin, root, ameet are "taken"
```

## API
```ts
const f = useForm({
  initialValues: { email: '', username: '' },
  rules:      { email: (v, all) => v.includes('@') ? null : 'Invalid email' },   // sync
  asyncRules: { username: (v, signal) => api.check(v, signal) },                 // -> message | null
  debounceMs: 400,
})
f.values, f.errors, f.visibleError(name), f.touched, f.dirty, f.isDirty,
f.validating, f.isChecking, f.isValid, f.handleChange, f.handleBlur, f.handleSubmit(fn), f.reset()
```

## Decisions
- **Sync errors are derived, not stored** (`useMemo` over values), so they can't go stale. Only async results live in state.
- **Touched gates display**: `errors` always holds the truth; `visibleError(name)` returns it only after blur or a submit attempt, so a fresh form isn't red.
- **Dirty** is "differs from initial", so typing then undoing is not dirty.
- **Refs for timers and request ids**, not state: handlers must read and clear the *current* timer synchronously, and writing them must not re-render.
- **Race handling, two layers**: each keystroke bumps a per-field request id and aborts the previous `AbortController` (the API gets an `AbortSignal`); a response is applied only if its id is still current. Without the id check, "al" (slow) resolving after "alex" (fast) would flag the wrong value. I confirmed the race test fails when that check is removed.
- No API call for input that already fails sync rules; a rejected check yields "Could not verify, please try again" instead of an eternal spinner; unmount clears timers and aborts requests; submit is blocked while a check is pending.
- `fakeApi.checkUsername` is deliberately slower for shorter names so the race is reproducible in the browser: type "al" then quickly "alex".

## Limits
- All state lives in one hook, so every keystroke re-renders the whole form. At 50 fields you'd want per-field subscriptions (the React Hook Form approach with uncontrolled inputs and refs, or a store with selectors).
- Strings only, equal-weight rules, no field arrays or cross-field async checks. An accepted async result is not re-validated at submit, so a server must re-check the username (a race remains between check and submit).
- Not exercised in a real browser here; behaviour is covered by jsdom tests.
