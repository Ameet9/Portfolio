export class HttpError extends Error {
  constructor(readonly status: number, message?: string) { super(message ?? `HTTP ${status}`) }
}

export const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** Worth retrying: the network failed, the server is struggling, or it asked us to slow down. A 4xx like 413 or 422 will fail forever. */
export function isRetryable(e: unknown): boolean {
  if (isAbort(e)) return false
  if (e instanceof HttpError) return e.status === 408 || e.status === 429 || e.status >= 500
  return e instanceof TypeError                       // fetch() rejects with TypeError on network failure
}

export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>

export const sleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')) }
    signal?.addEventListener('abort', onAbort, { once: true })
  })

export interface RetryOptions {
  delaysMs?: readonly number[]                        // one entry per retry: [1000, 2000] = 3 attempts in total
  jitter?: number                                     // 0..1: randomize each delay by up to +/- this fraction (avoids a retry stampede)
  random?: () => number
  sleep?: Sleep
  signal?: AbortSignal
  onRetry?: (attempt: number, error: unknown) => void
}

export async function withRetry<T>(fn: () => Promise<T>, o: RetryOptions = {}): Promise<T> {
  const { delaysMs = [1000, 2000], jitter = 0.2, random = Math.random, sleep: wait = sleep, signal, onRetry } = o
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (e) {
      if (attempt >= delaysMs.length || !isRetryable(e)) throw e
      onRetry?.(attempt + 1, e)
      const base = delaysMs[attempt] as number
      await wait(Math.max(0, base * (1 + jitter * (2 * random() - 1))), signal)
    }
  }
}
