export type ChunkStatus = 'pending' | 'uploading' | 'done' | 'failed'
export type Phase = 'idle' | 'running' | 'paused' | 'done' | 'failed'

export interface UploadState {
  uploadId: string
  fileName: string
  fileSize: number
  chunkSize: number
  chunks: ChunkStatus[]
  phase: Phase
  retries: number                   // how many chunk retries happened (shown in the UI, handy for demos)
}

export type Action =
  | { type: 'begin'; uploadId: string; fileName: string; fileSize: number; chunkSize: number; total: number }
  | { type: 'reconcile'; received: readonly number[] }       // the SERVER says which chunks it really has
  | { type: 'chunk'; index: number; status: ChunkStatus }
  | { type: 'retry' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'fail' }                                         // a non-chunk error (status check, verification) stopped the upload
  | { type: 'settle' }                                       // the pool finished: decide done vs failed
  | { type: 'verified' }                                     // server confirmed the assembled file
  | { type: 'reset' }

export const initialState: UploadState = {
  uploadId: '', fileName: '', fileSize: 0, chunkSize: 0, chunks: [], phase: 'idle', retries: 0,
}

export function uploadReducer(s: UploadState, a: Action): UploadState {
  switch (a.type) {
    case 'begin':
      return { uploadId: a.uploadId, fileName: a.fileName, fileSize: a.fileSize, chunkSize: a.chunkSize,
               chunks: Array<ChunkStatus>(a.total).fill('pending'), phase: 'running', retries: 0 }
    case 'reconcile': {
      const chunks = s.chunks.map((c, i) => (a.received.includes(i) ? 'done' : c === 'done' ? 'pending' : c) as ChunkStatus)
      return { ...s, chunks }                                // the server wins, in both directions: it may know more OR less than we do
    }
    case 'chunk':
      if (a.index < 0 || a.index >= s.chunks.length) return s
      return { ...s, chunks: s.chunks.map((c, i) => (i === a.index ? a.status : c)) }
    case 'retry':
      return { ...s, retries: s.retries + 1 }
    case 'pause':
      if (s.phase !== 'running') return s
      return { ...s, phase: 'paused', chunks: s.chunks.map((c) => (c === 'uploading' ? 'pending' : c)) }
    case 'resume':
      if (s.phase !== 'paused' && s.phase !== 'failed') return s
      return { ...s, phase: 'running', chunks: s.chunks.map((c) => (c === 'failed' ? 'pending' : c)) }
    case 'fail':
      if (s.phase !== 'running') return s
      return { ...s, phase: 'failed', chunks: s.chunks.map((c) => (c === 'uploading' ? 'pending' : c)) }
    case 'settle':
      if (s.phase !== 'running') return s                    // a pause that raced with the last chunk must not be overridden
      if (s.chunks.every((c) => c === 'done')) return s       // stays 'running' until the server verifies it
      return s.chunks.some((c) => c === 'failed') ? { ...s, phase: 'failed' } : s
    case 'verified':
      return s.chunks.every((c) => c === 'done') ? { ...s, phase: 'done' } : s
    case 'reset':
      return initialState
  }
}

export const doneCount = (s: UploadState) => s.chunks.filter((c) => c === 'done').length
export const progress = (s: UploadState) => (s.chunks.length ? doneCount(s) / s.chunks.length : 0)
export const allDone = (s: UploadState) => s.chunks.length > 0 && doneCount(s) === s.chunks.length
