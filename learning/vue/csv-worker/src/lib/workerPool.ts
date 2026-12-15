import type { WorkerRequest, WorkerResponse } from './protocol'

export interface WorkerLike {
  postMessage(msg: WorkerRequest): void
  terminate(): void
  onmessage: ((e: { data: WorkerResponse }) => void) | null
  onerror: ((e: unknown) => void) | null
}

interface Job {
  source: string | File
  resolve: (r: Extract<WorkerResponse, { type: 'done' }>) => void
  reject: (e: Error) => void
  onProgress?: (pct: number) => void
}

/** Fixed-size pool: jobs queue up, idle workers pull the next one. A crashed worker is replaced and its job fails. */
export class WorkerPool {
  private idle: WorkerLike[] = []
  private busy = new Map<WorkerLike, { id: number; job: Job }>()
  private queue: Job[] = []
  private nextId = 1
  private closed = false

  constructor(private factory: () => WorkerLike, readonly size = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1))) {
    for (let i = 0; i < size; i++) this.idle.push(this.spawn())
  }

  private spawn(): WorkerLike {
    const w = this.factory()
    w.onmessage = (e) => this.onMessage(w, e.data)
    w.onerror = () => this.onCrash(w)
    return w
  }

  run(source: string | File, onProgress?: (pct: number) => void) {
    if (this.closed) return Promise.reject(new Error('pool closed'))
    return new Promise<Extract<WorkerResponse, { type: 'done' }>>((resolve, reject) => {
      this.queue.push({ source, resolve, reject, onProgress })
      this.pump()
    })
  }

  private pump(): void {
    while (this.queue.length && this.idle.length) {
      const w = this.idle.pop()!, job = this.queue.shift()!, id = this.nextId++
      this.busy.set(w, { id, job })
      w.postMessage({ id, source: job.source })
    }
  }

  private onMessage(w: WorkerLike, msg: WorkerResponse): void {
    const cur = this.busy.get(w)
    if (!cur || cur.id !== msg.id) return                 // stale message from a job we gave up on
    if (msg.type === 'progress') { cur.job.onProgress?.(msg.pct); return }
    this.busy.delete(w); this.idle.push(w)
    msg.type === 'done' ? cur.job.resolve(msg) : cur.job.reject(new Error(msg.message))
    this.pump()
  }

  private onCrash(w: WorkerLike): void {
    const cur = this.busy.get(w)
    this.busy.delete(w); this.idle = this.idle.filter((x) => x !== w)
    w.terminate()
    cur?.job.reject(new Error('Worker crashed'))
    if (!this.closed) { this.idle.push(this.spawn()); this.pump() }
  }

  /** Terminate everything (call on unmount: a forgotten worker keeps running and holding memory). */
  close(): void {
    this.closed = true
    ;[...this.idle, ...this.busy.keys()].forEach((w) => w.terminate())
    this.busy.forEach(({ job }) => job.reject(new Error('pool closed')))
    this.queue.forEach((j) => j.reject(new Error('pool closed')))
    this.idle = []; this.busy.clear(); this.queue = []
  }
}
