# Dynamic Widget Dashboard (Angular)

Widgets (stats, to-do, weather) are created, configured and destroyed at **runtime** from a config array, with no widget hard-coded in the template.

```bash
npm install
npm start
npm test     # Karma/Jasmine (needs Chrome)
```

## How it works
| Piece | Role |
|---|---|
| `widget-registry.ts` | `type` string -> component class map, default layout, defensive `parseLayout` |
| `ViewContainerRef` (`#widgetHost`) | the spot in the DOM where components are inserted programmatically |
| `host.createComponent(Class, { injector })` | creates each widget; a custom `Injector` supplies `ACCENT_COLOR` to widgets that no template provides |
| `ref.setInput(name, value)` | sets inputs imperatively (Angular 14+); marks the OnPush view dirty like a template binding would |
| `ref.destroy()` | explicit cleanup, on remove and on dashboard destroy |
| `localStorage` | layout persisted on every change, restored on load |

## Why this matters
- **Memory:** a `ComponentRef` is not freed because you drop it from an array. It keeps its change detection, subscriptions and DOM until `destroy()`. The dashboard tracks every ref in a map; specs assert `ngOnDestroy` runs on remove and on dashboard destroy.
- **vs `NgComponentOutlet`:** the outlet is a convenient wrapper for "render one component chosen by a bound value". Manual `createComponent` gives control over many components, their inputs and their lifecycle, which this dashboard needs.
- **DI:** a dynamic component resolves providers from the injector it was created with (the host's by default). Passing a custom `Injector` scopes dependencies differently.
- **Security:** persisted layout is untrusted input. `parseLayout` drops unknown types (including `__proto__`/`constructor` via `Object.hasOwn`), non-object inputs and duplicate ids.

## Limits
Inputs from storage are applied without per-widget schema validation, so a hand-edited layout can pass wrong-typed values to a known widget (it renders wrongly; it cannot instantiate unregistered classes). No drag-and-drop reordering.
