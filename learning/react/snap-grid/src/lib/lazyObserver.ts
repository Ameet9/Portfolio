/**
 * Framework-agnostic "tell me once when this element becomes visible".
 * Kept out of React so it can be unit-tested with a fake IntersectionObserver.
 */
export interface ObserverLike {
  observe(el: Element): void;
  disconnect(): void;
}
export type ObserverFactory = (
  callback: (entries: Pick<IntersectionObserverEntry, 'isIntersecting'>[]) => void,
  options: IntersectionObserverInit,
) => ObserverLike;

const defaultFactory: ObserverFactory | null =
  typeof IntersectionObserver === 'undefined'
    ? null
    : (cb, opts) => new IntersectionObserver((entries) => cb(entries), opts);

/**
 * Calls `onVisible` at most once, then disconnects. Returns a cleanup that is safe to call any
 * number of times. Without IntersectionObserver (very old browsers) it fails open: load now.
 */
export function observeOnce(
  el: Element,
  onVisible: () => void,
  options: IntersectionObserverInit = {},
  factory: ObserverFactory | null = defaultFactory,
): () => void {
  if (!factory) {
    onVisible();
    return () => {};
  }
  let done = false;
  const observer = factory((entries) => {
    if (!done && entries.some((e) => e.isIntersecting)) {
      done = true;
      observer.disconnect(); // leaving it running is a classic leak
      onVisible();
    }
  }, options);
  observer.observe(el);
  return () => {
    done = true;
    observer.disconnect();
  };
}
