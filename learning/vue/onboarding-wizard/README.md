# Vue Onboarding Wizard (provide/inject + resume on refresh)

Three steps (Personal info -> Preferences -> Review & submit) sharing state through `provide`/`inject`, per-step validation gating, and a draft that survives refresh.

```bash
npm install
npm run dev
npm test        # vitest: validation gating + persistence + submit
npm run build   # vue-tsc + vite build
```

## Design

| Concern | Decision | Why |
|---|---|---|
| Shared state | `useWizard()` composable, provided in `App.vue` via a typed `InjectionKey` | Subtree-scoped state; Pinia would be overkill |
| Validation | One validator per step in `validation.ts` | Rules live with the step; a 4th step touches nothing else |
| Gating | `goTo` refuses to move forward unless all earlier steps are valid | Cannot reach Review by skipping; Back never needs validation |
| Persistence | `watch([data, currentStep], ..., { deep: true })` | `data` is nested; shallow watch misses field edits |
| Hydration | Inside the composable, not `onMounted` | State owner owns restore; works before first render |
| Trust | Draft JSON is parsed defensively, merged over defaults, step restored through `goTo` | localStorage is user-controlled: a tampered draft cannot bypass validation |
| Storage | Injected `StorageLike` | Tests use an in-memory fake; no DOM needed |
| Submit | Revalidates every step, then clears the draft | Never trust the UI path alone |

## Trade-offs

- localStorage drafts are per-device and plaintext: do not store sensitive fields (passwords, ID numbers) in them. Server-side drafts fix sync but need an API and partial-data handling.
- Persisted step is restored only as far as earlier steps validate.

## Interview notes

- `provide/inject` vs Pinia: use it for state scoped to one subtree; Pinia for app-wide/cross-tree state and devtools.
- `watch` on a reactive object is already deep in Vue 3; `deep: true` is explicit here because we watch an array of sources.
