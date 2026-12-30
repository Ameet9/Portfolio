# Zoneless Change Detection Lab (Angular 18)

The same 20-widget dashboard built three ways, instrumented to **count change-detection cycles and widget view checks**, so the Zone.js versus zoneless difference is a measurement, not a claim. Each widget updates itself from its own `setInterval` (deliberately not an Angular-aware API, since that is the kind of invisible async work Zone.js patches).

| variant | state | components | Zone.js loaded? |
|---|---|---|---|
| **A** | plain fields | default change detection | yes |
| **B** | signals | `OnPush` | yes |
| **C** | signals | `OnPush` | **no** (`provideExperimentalZonelessChangeDetection`) |

Variant B is not in the original brief. I added it so that "removing Zone.js" and "using signals with OnPush" are measured separately instead of being bundled together.

```bash
npm install
npm run build:all     # builds dist/plain, dist/zone-signals, dist/zoneless
npm test              # Karma + headless Chrome, 10 tests (set CHROME_BIN to your Chrome)
```
Serve a `dist/<variant>/browser` folder from any static server at the site root (the page uses `<base href="/">`) and open it: a live panel above the app shows ticks per second, widget checks per second and data updates per second.

## Measured (real Chrome, 10 s window, one run each, same machine)
| | change-detection ticks/s | widget view checks/s | data updates/s | widget checks per update | JS shipped (about) |
|---|---|---|---|---|---|
| A zone + plain + default | 44.2 | **884** | 44.2 | 20 | 143 kB (44 kB gz) |
| B zone + signals + OnPush | 44.3 | **44.3** | 44.3 | 1 | 145 kB (44 kB gz) |
| C zoneless + signals + OnPush | **35.6** | 44.1 | 44.2 | 1 | **110 kB (33 kB gz)** |

What this shows:
1. **Almost all of the per-update saving comes from signals plus `OnPush`, not from removing Zone.js.** B checks 1 widget per update where A checks 20 (a 20x drop in view checks), and B still runs Zone.js.
2. **Removing Zone.js changed three smaller things:** ticks fell about 20% (35.6 against 44.3 per second) because the zoneless scheduler **coalesces** several signal changes in the same moment into one tick, where Zone.js ran one tick per timer; the JS payload dropped by the 34.5 kB (11.3 kB gz) `zone.js` polyfill; and `Zone` no longer exists as a global, which the browser check confirms.
3. So "zoneless makes change detection faster" is true mainly because zoneless *forces* you into the signal/`OnPush` discipline. Zone.js apps can get most of the view-check saving by adopting it voluntarily.

Caveats: single 10 s runs, no variance measured; widget checks count template evaluations of my own instrumented widget, not total framework work; this is a toy workload and says nothing about real app speed or frame times.

## How it is measured
- Every `ApplicationRef` tick is counted by wrapping `_tick`. In Angular 18.2 the public `tick()` calls the private `_tick()`, and the zoneless scheduler calls `_tick()` directly. **My first attempt wrapped `tick()` and reported 0 ticks for the zoneless build**, which was wrong; the DOM was updating. This relies on a private API and is for measurement only.
- Each widget template calls `touch()`, which increments a counter, so it counts how often that widget's view is evaluated.
- The numbers are drawn by plain DOM code outside Angular, so displaying them cannot trigger change detection and distort the measurement.

## Verified
- The three builds succeed; in real Chrome all show 20 widgets, DOM counts grow, the dark-mode toggle works, and there are no console errors. `Zone` exists as a global in A and B and is `undefined` in C.
- **10 Karma tests:** meter helpers; a signal change updates the DOM in zoneless mode; **the stale-UI trap** (a plain field changed in an `OnPush` component stays stale under zoneless until `markForCheck()` repairs it); the dark-mode signal on click; **the headline claim as a test** (with Zone.js and fake timers: default CD checks more than 15 widgets per update, signals + `OnPush` fewer than 1.5); interval cleanup on destroy.
- **Limit of the unit tests:** Karma loads Zone.js itself (Angular prints NG0914), so the zoneless tests cannot prove Zone.js is absent. The real build in Chrome does.

## Why the numbers differ
- **Zone.js** patches `setTimeout`, promises and event listeners, and runs a change-detection pass whenever any of them finishes, whether or not anything relevant changed. With default components each pass walks every view.
- **Signals** record which template reads which value. When a signal changes, Angular marks exactly the views that read it dirty, so `OnPush` skips the rest.
- **Zoneless** removes the "anything async finished" trigger. Only signals, template events, `markForCheck`, `async` pipe and a few other notifications schedule a tick.

## Trade-off and gotchas
- In zoneless mode a plain field mutation is invisible (test above). Everything that changes view state must be a signal, an `async` pipe, or paired with `markForCheck()`. Missing one gives a stale UI with no error.
- Libraries that assume Zone.js may misbehave; the API was experimental in Angular 18 (renamed `provideZonelessChangeDetection` in later versions).
- Bridging RxJS to templates: `toSignal()` from `@angular/core/rxjs-interop`, or the `async` pipe.

## Interview answers
- **How does Angular know when to re-render?** Zone.js patches async APIs and triggers `ApplicationRef.tick()` when the zone empties; in zoneless mode signals and explicit notifications schedule it.
- **`OnPush` vs zoneless:** `OnPush` limits which views a tick checks; zoneless limits when a tick happens at all.
- **When is Zone.js a real problem?** A big tree with frequent unrelated async events: every event re-checks the whole tree unless subtrees are `OnPush`.
