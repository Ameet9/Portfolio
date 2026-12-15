/**
 * Run `worker` over `items` with at most `concurrency` in flight. When one finishes, the next item is pulled
 * immediately (a worker pool, not batches of N that wait for their slowest member).
 * The pool never throws because an item failed: the worker is responsible for recording its own failure, so one bad
 * chunk cannot stop the others. Aborting stops pulling NEW items; in-flight ones are the worker's job to cancel.
 */
export async function runPool<T>(items: readonly T[], worker: (item: T) => Promise<void>, concurrency: number,
                                 signal?: AbortSignal): Promise<void> {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new RangeError('concurrency must be a positive integer')
  let next = 0
  const lane = async () => {
    while (!signal?.aborted && next < items.length) {
      const item = items[next++] as T
      await worker(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane))
}
