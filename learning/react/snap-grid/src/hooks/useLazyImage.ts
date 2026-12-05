import { RefObject, useEffect, useState } from 'react';
import { observeOnce } from '../lib/lazyObserver';

/**
 * True once `ref`'s element has come within `rootMargin` of the viewport. Encapsulates observer
 * setup AND teardown so a card only calls one hook. With `enabled: false` it is true immediately
 * (the un-optimised baseline).
 */
export function useLazyImage<T extends Element>(
  ref: RefObject<T>,
  { rootMargin = '200px', enabled = true }: { rootMargin?: string; enabled?: boolean } = {},
): boolean {
  const [shouldLoad, setShouldLoad] = useState(!enabled);

  useEffect(() => {
    if (!enabled || shouldLoad || !ref.current) return;
    return observeOnce(ref.current, () => setShouldLoad(true), { rootMargin });
  }, [enabled, shouldLoad, rootMargin, ref]);

  return shouldLoad;
}
