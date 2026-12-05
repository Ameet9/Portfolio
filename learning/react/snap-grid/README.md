# SnapGrid: lazy-loaded image gallery with blur-up placeholders (React)

30 images in a responsive grid. Images are requested only when their card nears the viewport; until then (and while loading) a blurred colour placeholder shows, then the photo cross-fades in.

```bash
npm install
npm run dev
npm test         # vitest: observer, limiter, image helpers (pure logic, Node)
npm run build    # tsc + vite build
```

Use the **Lazy / Eager baseline** toggle: the toolbar shows "Requested N of 30 images", so the win is visible without DevTools.

## Measured
Built app rendered in headless Chrome at 1280x800 on first load: **16 of 30** images requested in lazy mode (those within the viewport + `rootMargin: 200px`), versus all 30 in the eager baseline. Scrolling requests the rest on demand. (Browser run checks the request count only. Image fetches go to picsum.photos and may fail offline; failed cards show "Image unavailable".)

## Structure
- `lib/lazyObserver.ts`: `observeOnce(el, onVisible, options)`: fires once, disconnects itself, returns an idempotent cleanup, and **fails open** (loads immediately) where `IntersectionObserver` is missing. Framework-free so it is tested with a fake observer.
- `hooks/useLazyImage.ts`: thin React wrapper (`rootMargin: '200px'`); one hook per card instead of repeated boilerplate.
- `lib/limiter.ts`: `Limiter(6)` caps concurrent downloads (FIFO queue). Answers "which images load first when many appear together?": bounded, in order, rather than all at once.
- `components/ImageCard.tsx`: sets `<img src>` only when visible **and** a slot is free; releases the slot on load, error or unmount.

## Decisions worth explaining
- **Control the request, not the visibility.** `<img src>` hidden with CSS still downloads, so `src` is not rendered until needed. `width`/`height` plus `aspect-ratio` reserve space and avoid layout shift.
- **Cleanup everywhere.** The observer disconnects after firing and on unmount; the limiter slot is released on unmount even if still queued (all tested). Runs under `StrictMode`, whose double-mount exercises exactly these cleanups.
- **IntersectionObserver over scroll listeners:** async and browser-optimised rather than firing on every scroll tick and forcing layout reads.
- **JS vs native `loading="lazy"`:** native is simpler but uses fixed browser heuristics. JS gives custom margins, placeholders, concurrency control and analytics hooks.
- **Placeholder** is a deterministic CSS gradient per image (no request). A real app would ship a tiny base64 LQIP or BlurHash from the server.
- Respects `prefers-reduced-motion`.

## Limits
- Component behaviour (hook + card) is verified by type-check, build and one headless render; there is no React DOM test environment in this repo, so only the pure modules have unit tests.
- Failed images are not retried. Placeholder is a colour, not a real blurred thumbnail.
