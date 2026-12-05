# ComponentForge: standalone mini UI library

Three standalone components (no NgModules) built around content projection.

| Component | Technique |
|---|---|
| `<app-card>` | Single-slot `<ng-content>` plus named slots (`[card-header]`, `[card-footer]`) |
| `<app-tabs>` / `<app-tab>` | `@ContentChildren` + `QueryList` to discover consumer-declared children; parent owns the active index |
| `<app-modal>` | Consumer passes an `<ng-template>`; instantiated only when open, with `data` and `close` via template context |

```bash
npm install
npm start      # demo page
npm test       # Karma/Jasmine (needs Chrome)
```

## Design decisions
- **Tabs hold no state.** The parent renders only the active tab via `ngTemplateOutlet`, and owns `activeIndex` because only one tab can be active, so the state belongs in the common ancestor. The index is clamped, so removing tabs at runtime stays in range.
- **Projection is eager; templates are lazy (found by the specs).** Components inside plain `<app-tab>` markup are *created* up front, because projected nodes belong to the consumer's view even when `<ng-content>` isn't rendered. Wrap the content in an `<ng-template>` inside the tab for truly lazy creation. Both behaviours are asserted.
- **`ng-content` vs `ng-template`.** `ng-content` content is created immediately, whether or not it is shown. `ng-template` content does not exist until instantiated, which is what a closed modal needs.
- **Accessibility:** tablist/tab/tabpanel roles, roving `tabindex`, Arrow/Home/End keys, `role="dialog"` with `aria-modal`, Escape and backdrop click to close.

## Known limitations
- The modal does not trap focus or restore it to the opener; a production version would use the CDK `FocusTrap`.
- No `@ContentChildren` descendants option, so tabs must be direct children of `<app-tabs>`.
