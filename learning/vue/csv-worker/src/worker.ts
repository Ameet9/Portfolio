import { aggregateCsv } from './lib/aggregate'
import { MAX_BYTES, WorkerRequest, WorkerResponse } from './lib/protocol'

/** Separate from the `self.onmessage` wiring so tests can call it with a fake `post`. */
export async function handle(req: WorkerRequest, post: (r: WorkerResponse) => void): Promise<void> {
  const t0 = Date.now()
  try {
    // A File is cloned by reference, not copied; reading it HERE keeps even the read off the main thread.
    const size = typeof req.source === 'string' ? req.source.length : req.source.size
    if (size > MAX_BYTES) throw new Error('File too large (limit 100 MB)')
    const text = typeof req.source === 'string' ? req.source : await req.source.text()
    const result = aggregateCsv(text, (pct) => post({ id: req.id, type: 'progress', pct }))
    post({ id: req.id, type: 'done', result, ms: Date.now() - t0 })
  } catch (e) {
    post({ id: req.id, type: 'error', message: e instanceof Error ? e.message : 'Processing failed' })
  }
}

if (typeof self !== 'undefined' && 'postMessage' in self && typeof (self as { document?: unknown }).document === 'undefined') {
  self.onmessage = (e: MessageEvent<WorkerRequest>) => { void handle(e.data, (r) => self.postMessage(r)) }
}
