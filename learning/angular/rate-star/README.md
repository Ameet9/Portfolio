# RateStar — a star rating that is a real Angular form control

`<app-rate-star formControlName="rating" [max]="5" required clearable />` — works with reactive forms **and** `ngModel`.

Two *separate* interfaces, both provided on the component:
* **`ControlValueAccessor`** (`NG_VALUE_ACCESSOR`, `forwardRef` because the class isn't defined yet when the decorator runs): `writeValue` (forms → view; deliberately does **not** call `onChange`, or it would echo back), `registerOnChange`/`registerOnTouched` (view → forms), `setDisabledState` (`form.disable()` blocks mouse and keys, sets `aria-disabled`, removes the tab stop).
* **`Validator`** (`NG_VALIDATORS`): `{required: true}` for null/0 when `[required]`, `{range: {min, max, actual}}` for values the stars can't show (9, 2.5, -1, `'abc'` patched in from outside). `registerOnValidatorChange` is wired to an `effect` on `required`/`max`, so toggling `[required]` or shrinking `[max]` re-validates immediately (tested).

Other details: `touched` fires when focus leaves the *whole group* (not when moving between stars) or on click/keyboard; roving `tabindex` (one tab stop), `role=radiogroup/radio`, `aria-checked`; ←/→/↑/↓ change the value, Home/End jump, Enter/Space select, Backspace clears when `clearable`; OnPush + signals; hover preview.

Demo `AppComponent`: reactive form with a required rating, Submit disabled while invalid, buttons for `patchValue(4)`, `patchValue(9)` (invalid), `reset`, `disable`.

## Verification
24 Karma/Jasmine tests in headless **Chrome 158** (real DOM events, real forms module): rendering, forms→view (`patchValue/setValue/reset`, no echo: `valueChanges` fires once), view→forms (value, dirty, touched), **a negative-control component that "forgets" `onChange` and leaves `form.value` stale** (the classic CVA bug, reproduced on purpose), touched semantics, required/range/dynamic validation, disabled, clearable, keyboard + ARIA, hover, `ngModel` both directions, standalone use, garbage `writeValue`. `ng build` passes.
Mutation checks: 21 hand-made mutants; 19 caught on the first run; 1 more (hover while disabled) after a new test; 1 survivor is **equivalent** — removing the upper clamp in `shown()` changes nothing visible because only `max` stars are rendered anyway. (A mutant that breaks compilation would also show as "caught"; the ones I ran are compile-valid.)
**Not verified:** half-stars, RTL layout, screen-reader output (only ARIA attributes asserted, not a real AT), Safari/Firefox, `ngModel` with `ngModelOptions.updateOn: 'blur'`.
