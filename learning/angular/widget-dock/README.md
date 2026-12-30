# WidgetDock — dynamic Angular components, safely

A dock that creates widgets **at runtime** from a registry using `ViewContainerRef.createComponent`, feeds them inputs with
`ComponentRef.setInput`, and destroys them cleanly. Standalone components, `OnPush` everywhere, Angular 18.

## What it demonstrates
- `createComponent` into an `<ng-container #slot>`; **`setInput`** (not assigning properties) so OnPush widgets are marked dirty.
- `ref.destroy()` runs `ngOnDestroy` and removes the DOM. A test counts live timers: zero after remove and after destroying the dock (no leaks).
- Outputs: each widget emits `closeRequested`; the dock subscribes and unsubscribes on removal.
- Reorder with `ViewContainerRef.move`, with DOM order and saved order kept in sync.
- **Registry as an allow-list**: unknown types (including `__proto__`, `constructor`) are rejected; only declared inputs of the declared type
  are applied (strings length-capped, numbers must be finite); everything else is dropped. Applies to `add`, `update` and restoring.
- Persistence to `localStorage` is treated as **untrusted input**: corrupt JSON, wrong shapes, unknown types, oversized lists all restore
  safely (max 24 widgets). Storage errors (quota/private mode) never break the UI.
- Text is rendered through Angular interpolation, so `<img onerror>` stays text.

## Run
`npm install`, `npm run build`, `npm test` (Karma + ChromeHeadless). (`ng serve` for the demo page.)

## Verification (honest)
- 16 Jasmine tests pass in headless Chrome 158; `ng build` succeeds.
- Mutation checks caught: skipping `destroy` (2 tests fail), skipping `setInput` (4), skipping sanitisation (1), not moving the DOM node (1), removing the widget cap (1). A mutant removing only the prototype-key guard in `sanitizeInputs` did not compile, so it is **not** a verified catch.
- Not done: running the demo page by hand in a browser, drag-and-drop, per-widget error boundaries, lazy-loaded widgets via `import()`.
