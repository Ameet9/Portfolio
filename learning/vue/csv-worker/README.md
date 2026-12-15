# CSV on a Web Worker (Vue 3 + Vite + TypeScript)

Aggregates a large CSV (`date,category,amount`) twice, on the main thread (deliberately naive) and in a Web Worker, with a click counter and a "longest UI stall" meter so the difference is visible.

```bash
npm install
npm test         # 16 vitest tests
npm run build    # vue-tsc + vite build (bundles the worker as its own chunk)
npm run dev      # Generate 200k rows -> click "Process on main thread" and mash the counter, then try the worker
```

## Measured in a browser (headless Chrome, 200,000 generated rows)
Driven with puppeteer-core against `vite preview`. Two rounds; each run was timed by the in-page meter and by an independent 10 ms probe timer injected by the test harness. Both agree:

| Mode | Run time | Longest UI stall (app meter) | Longest gap, independent probe |
|---|---|---|---|
| Main thread, round 1 | 306 ms | 307 ms | 325 ms (6 ticks) |
| Web worker, round 1 | 309 ms | 2 ms | 11 ms (36 ticks) |
| Main thread, round 2 | 246 ms | 217 ms | 226 ms (6 ticks) |
| Web worker, round 2 | 246 ms | 1 ms | 12 ms (28 ticks) |

Reading: the worker is **not faster** (same total time, plus copy cost); what it buys is that the page keeps handling timers and events (stall about 1-12 ms vs 220-325 ms). Caveats: one machine, headless Chrome, a 200k-row file is only ~0.25 s of work, so the freeze is short; a real spam-click was not simulated, the timer probe stands in for it. Earlier I had a meter bug (it could report the previous run's stall) and a harness that read the number too early; both are fixed.

## Layout
- `lib/aggregate.ts`: pure aggregation (no DOM): totals by category and by month in **integer cents** (no float drift), malformed rows counted not fatal, header validated, progress callback, deterministic data generator.
- `worker.ts`: thin message handler; `handle(req, post)` is exported so tests call it without a real worker.
- `lib/workerPool.ts`: stretch goal. Fixed-size pool, job queue, idle workers pull work, a crashed worker is terminated and replaced (only its job fails), `close()` terminates all and rejects pending jobs. Takes a worker factory, so it is tested with fakes.
- `components/App.vue`: UI, heartbeat meter, cleanup (`pool.close()` in `onBeforeUnmount`: a forgotten worker keeps running and holding memory).

## Decisions
- **Send the `File`, not its text.** A `File` is structured-cloned by reference, and the worker reads it with `file.text()`, so even reading and copying a big file stays off the UI thread. Generated data is sent as a string (copied once).
- **Progress via messages** every 20,000 rows; messages are tagged with a job id so stale ones from an abandoned job are ignored.
- 100 MB input cap; `Object.create(null)` result maps so a category named `__proto__` is just data (tested).
- The naive path waits 30 ms before computing so "Running..." can paint, then blocks; that block is the point of the demo.

## Limits
The worker does the same single-threaded work, so total time is no shorter (the win is responsiveness, and the pool only helps with several files). For tiny inputs the worker's startup and cloning overhead can cost more than it saves. Parsing is a plain `split(',')`, so quoted fields containing commas are counted as malformed rather than parsed.
