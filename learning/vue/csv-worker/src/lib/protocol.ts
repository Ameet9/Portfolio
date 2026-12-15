import type { Aggregate } from './aggregate'

export type WorkerRequest = { id: number; source: string | File }
export type WorkerResponse =
  | { id: number; type: 'progress'; pct: number }
  | { id: number; type: 'done'; result: Aggregate; ms: number }
  | { id: number; type: 'error'; message: string }

export const MAX_BYTES = 100 * 1024 * 1024
