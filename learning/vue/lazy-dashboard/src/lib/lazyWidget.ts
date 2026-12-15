import { defineAsyncComponent, type AsyncComponentLoader, type Component } from 'vue'

export interface LazyOptions { retries?: number; backoffMs?: number }

/**
 * defineAsyncComponent with automatic retry for chunk-load failures (flaky network, deploy replaced the
 * file). `suspensible` stays at its default (true), so once retries are exhausted the error propagates to
 * the nearest error boundary instead of being swallowed by the async component.
 */
export function lazyWidget(loader: AsyncComponentLoader, { retries = 2, backoffMs = 300 }: LazyOptions = {}): Component {
  return defineAsyncComponent({
    loader,
    onError(error, retry, fail, attempts) {
      if (attempts <= retries) setTimeout(retry, backoffMs * attempts)
      else fail()
      void error
    },
  })
}
