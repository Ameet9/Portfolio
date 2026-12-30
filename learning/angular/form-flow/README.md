# FormFlow

A 3-step job-application wizard (Personal → Experience → Review & submit) for Angular 18, with **one signal-based service as the shared store** (no NgRx).

- `WizardStateService`: `formData` signal, `updateStep(partial)` (merge + sanitise + persist), `isStepComplete(n)`, `firstIncompleteStep()`, `submit()`, `clear()`, `adoptFromStorageEvent()`.
- Each step is its own **Reactive Form**: it patches its initial values from `wizardState.formData()` on creation, and pushes every change back to the service (so partial drafts survive a refresh). Validation lives in pure functions (`wizard.model.ts`) used by the forms **and** by the guards and `submit()`.
- **Functional route guards** (`stepGuard(n)`): typing `#/step/3` directly redirects to the first incomplete step. A hidden Next button would not stop that.
- **localStorage**: persisted on every update, rehydrated in the service constructor; stored JSON is treated as untrusted (`sanitize` fixes types and caps lengths, junk falls back to empty; a throwing/absent storage just means "in memory only"). Cleared on **successful** submit only; a failed submit keeps the draft.
- **Other tabs**: a `storage` event listener adopts the other tab's draft (last write wins).

```
npm test       # ng test, ChromeHeadless (CHROME_BIN if needed)
npm run build
```
`node_modules` here is a junction to `../zoneless-lab/node_modules` (same Angular 18 set). Standalone: `npm install` (no lockfile committed).

## Verified
- 23 Karma/Jasmine tests in headless Chrome pass: validation rules, sanitising of hostile stored data, persistence and rehydrate, throwing/null storage, step-completeness rules, submit success/failure/in-flight double-submit/incomplete draft, cross-tab adoption, guards on directly typed URLs (including going back and unknown routes), and the real components end to end (typing saves drafts, Next blocked until valid, pre-filled form after rehydrate, review shows text not HTML, failed submit keeps the draft).
- 10 mutants: 9 caught (guard allows all, no clear on success, clear on failure, submit skips validation, no in-flight guard, any storage key accepted, no persist, weak email check), the "guard off by one" mutant makes the app redirect to itself forever, so the test run **hangs** (detected by timeout, not an assertion). A tenth survived at first (no sanitise on update); I added a test and it is now caught.
- **Real Chrome** (puppeteer-core on the production build, isolated context): typed `#/step/3` and `#/step/2` on a fresh start both land on step 1; invalid Next stays and shows the error; a refresh restores the typed name and the step-2 fields; `<b>bold?</b>` in the summary is shown as text (0 `<b>` elements); editing the draft in a second tab updated the first tab's review page; after submit the draft is gone from localStorage and a reload goes back to step 1.

## Not verified / limits
- Guards run on **navigation only**: if the draft becomes invalid while you are already on step 3, you are not ejected until the next navigation (a test documents this); `submit()` re-validates, so nothing invalid is sent.
- Cross-tab sync updates the service, but an *already open* step form is not re-patched (forms read the shared state only on creation). A real product would also decide how to resolve conflicts, not just last-write-wins.
- The API is a mock (`SUBMIT_API`, 400 ms timer). No real HTTP, no server-side validation (which a real app must repeat), no accessibility audit, only Chrome.
- localStorage holds personal data in clear text; for sensitive fields consider not persisting them at all.
