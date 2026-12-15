# PluggableLogger (Angular 18)

Angular dependency injection, shown with a logger. Components call `LoggerService`. Which sinks receive the message is DI configuration, not component code.

## Concepts shown
- **`InjectionToken` + `multi: true`**: `LOGGER_SINKS` collects every registered sink into one array. Without `multi`, the last provider wins and you don't get an array (there is a test for it).
- **Config tokens**: `LOGGER_CONSOLE`, `REMOTE_TRANSPORT` and `REMOTE_FLUSH_MS` let tests inject fakes, so nothing real is logged.
- **Hierarchical injectors**: the same `ActionsComponent` class gets a different logger depending on where it sits. `QuietScreenComponent` re-provides the sinks for its subtree only.
- **Gotcha, pinned by a test**: overriding only `LOGGER_SINKS` in a child is not enough. A `LoggerService` already built in the parent keeps using the parent's sinks. You must also re-provide `LoggerService` (the `provideLogging(...)` helper does both).
- **Lifecycle**: `BufferedRemoteLoggerSink` batches entries, flushes on a timer, keeps entries if the transport fails, drops the oldest past 1000 entries, and flushes and clears its interval in `ngOnDestroy`.

## Safety
- Messages are sanitized before any sink sees them. CR/LF and control characters are escaped, so input can't forge log lines, and messages are truncated at 2000 characters.
- A throwing sink never stops the other sinks or the caller. Failures are counted in `LoggerService.failures()`.
- The remote transport is injected. No endpoints or secrets are in the code.

## Run
```
npm install
npm start
npm test        # Karma + Chrome
npx ng build
```

## Verified (actually run)
- `tsc` for the app and spec configs: clean.
- Karma, headless Chrome: **18 of 18 pass**.
- `ng build`: OK, 150 kB initial (46 kB transfer).
- Built app served and driven in headless Chrome. The app-level console and remote sinks each received 2 entries, the quiet screen showed only the noop sink, and bootstrap raised no DI errors. A 404 (probably the favicon, not checked) was the only page error besides the intended `[ERROR]` console line.

## Limits
- The remote sink's transport is a demo stub. No real HTTP exporter was written or tested.
- The "quiet screen got nothing" claim is covered by a unit test. In the browser the noop sink's counter always reads 0, so that check says little.
- I did not mutation-test the suite. All 18 tests passed on the first run.
