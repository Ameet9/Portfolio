import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { UploadApi } from './lib/api'
import { chunkCount, sliceChunk } from './lib/chunks'
import { runPool } from './lib/pool'
import { allDone, initialState, progress, uploadReducer } from './lib/reducer'
import { HttpError, isRetryable, withRetry } from './lib/retry'
import { clearSession, loadSession, matches, saveSession } from './lib/session'
import { useUploader } from './hooks/useUploader'

const noWait = { sleep: async () => {}, jitter: 0 }
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m } }
const file = (size: number, name = 'a.bin') => new File([new Uint8Array(size).map((_, i) => i % 251)], name, { lastModified: 1_700_000_000_000 })

/** In-memory server with the real server's semantics: idempotent chunk store, status, verification. */
function fakeServer(opts: { failOn?: (index: number, attempt: number) => number | null; latency?: number } = {}) {
  const store = new Map<string, Map<number, number>>()           // uploadId -> index -> byte length
  const attempts = new Map<number, number>()
  const log: number[] = []
  let inFlight = 0, maxInFlight = 0
  const api: UploadApi = {
    async uploadChunk(id, index, data, signal) {
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight)
      try {
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, opts.latency ?? 2)
          signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('x', 'AbortError')) }, { once: true })
        })
        const n = (attempts.get(index) ?? 0) + 1; attempts.set(index, n)
        const status = opts.failOn?.(index, n) ?? null
        if (status) throw new HttpError(status)
        log.push(index)
        const parts = store.get(id) ?? new Map(); parts.set(index, data.size); store.set(id, parts)
      } finally { inFlight-- }
    },
    async received(id) { return [...(store.get(id)?.keys() ?? [])].sort((a, b) => a - b) },
    async complete(id, total, size) {
      const parts = store.get(id) ?? new Map()
      const missing = Array.from({ length: total }, (_, i) => i).filter((i) => !parts.has(i))
      if (missing.length) throw new HttpError(409)
      const got = [...parts.values()].reduce((a, b) => a + b, 0)
      if (got !== size) throw new HttpError(409)
      return { size: got, sha256: 'x' }
    },
  }
  return { api, store, log, attempts, maxInFlight: () => maxInFlight }
}

describe('chunks', () => {
  it('counts and slices', () => {
    expect(chunkCount(0, 10)).toBe(1); expect(chunkCount(10, 10)).toBe(1); expect(chunkCount(11, 10)).toBe(2); expect(chunkCount(25, 10)).toBe(3)
    const f = file(25)
    expect([0, 1, 2].map((i) => sliceChunk(f, i, 10).size)).toEqual([10, 10, 5])
    expect(() => sliceChunk(f, 3, 10)).toThrow(RangeError); expect(() => sliceChunk(f, -1, 10)).toThrow(RangeError)
    expect(() => chunkCount(1, 0)).toThrow(RangeError); expect(() => chunkCount(-1, 5)).toThrow(RangeError); expect(() => chunkCount(1.5, 5)).toThrow(RangeError)
  })
})

describe('reducer', () => {
  const begun = uploadReducer(initialState, { type: 'begin', uploadId: 'u', fileName: 'f', fileSize: 30, chunkSize: 10, total: 3 })
  it('tracks chunks and progress; finishes only when the server verifies', () => {
    let s = begun
    for (let i = 0; i < 3; i++) s = uploadReducer(s, { type: 'chunk', index: i, status: 'done' })
    expect(allDone(s) && progress(s) === 1 && s.phase === 'running').toBe(true)
    expect(uploadReducer(uploadReducer(s, { type: 'settle' }), { type: 'verified' }).phase).toBe('done')
    expect(uploadReducer(begun, { type: 'verified' }).phase).toBe('running')            // not all chunks done: refuse
  })
  it('reconcile trusts the server in both directions', () => {
    let s = uploadReducer(begun, { type: 'chunk', index: 0, status: 'done' })
    s = uploadReducer(s, { type: 'reconcile', received: [1, 2, 99] })
    expect(s.chunks).toEqual(['pending', 'done', 'done'])                              // 0 was forgotten by the server, 99 ignored
  })
  it('pause returns in-flight chunks to pending; a late settle cannot override a pause', () => {
    let s = uploadReducer(begun, { type: 'chunk', index: 1, status: 'uploading' })
    s = uploadReducer(s, { type: 'pause' })
    expect(s.phase).toBe('paused'); expect(s.chunks[1]).toBe('pending')
    expect(uploadReducer(s, { type: 'settle' }).phase).toBe('paused')
  })
  it('failed chunks become pending again on resume; out-of-range updates are ignored', () => {
    let s = uploadReducer(begun, { type: 'chunk', index: 2, status: 'failed' })
    s = uploadReducer(s, { type: 'settle' }); expect(s.phase).toBe('failed')
    s = uploadReducer(s, { type: 'resume' }); expect(s.phase).toBe('running'); expect(s.chunks[2]).toBe('pending')
    expect(uploadReducer(s, { type: 'chunk', index: 7, status: 'done' })).toBe(s)
  })
})

describe('runPool', () => {
  it('never exceeds the concurrency limit and processes every item exactly once', async () => {
    let live = 0, peak = 0; const seen: number[] = []
    await runPool(Array.from({ length: 20 }, (_, i) => i), async (i) => {
      live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 3 + (i % 4))); seen.push(i); live--
    }, 3)
    expect(peak).toBe(3); expect(seen.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i))
  })
  it('keeps lanes full: a slow item does not hold back the others (not batches)', async () => {
    const t0 = Date.now()
    await runPool([200, 10, 10, 10, 10, 10, 10], (ms) => new Promise((r) => setTimeout(r, ms)), 2)
    expect(Date.now() - t0).toBeLessThan(280)            // batches of 2 would need ~230 ms+; lanes finish in ~200 ms
  })
  it('stops pulling new items after abort, and validates concurrency', async () => {
    const ctl = new AbortController(); let n = 0
    await runPool(Array.from({ length: 50 }, (_, i) => i), async () => { n++; if (n === 5) ctl.abort() }, 2, ctl.signal)
    expect(n).toBeLessThan(10)
    await expect(runPool([1], async () => {}, 0)).rejects.toThrow(RangeError)
  })
})

describe('withRetry', () => {
  it('backs off 1s then 2s and gives up after 3 attempts', async () => {
    const waits: number[] = []; let calls = 0
    await expect(withRetry(async () => { calls++; throw new HttpError(503) }, { sleep: async (ms) => void waits.push(ms), jitter: 0 })).rejects.toThrow('503')
    expect(calls).toBe(3); expect(waits).toEqual([1000, 2000])
  })
  it('stops as soon as it succeeds; does not retry 4xx or aborts', async () => {
    let n = 0
    expect(await withRetry(async () => { if (++n < 2) throw new HttpError(500); return 'ok' }, noWait)).toBe('ok')
    let calls = 0
    await expect(withRetry(async () => { calls++; throw new HttpError(413) }, noWait)).rejects.toThrow()
    expect(calls).toBe(1)
    expect([isRetryable(new HttpError(429)), isRetryable(new HttpError(408)), isRetryable(new HttpError(404)), isRetryable(new TypeError('x')),
            isRetryable(new DOMException('x', 'AbortError')), isRetryable(new Error('x'))]).toEqual([true, true, false, true, false, false])
  })
  it('jitter keeps delays inside +/-20% of the base', async () => {
    const waits: number[] = []
    await withRetry(async () => { throw new HttpError(500) }, { sleep: async (ms) => void waits.push(ms), random: () => 1 }).catch(() => {})
    expect(waits).toEqual([1200, 2400])
  })
})

describe('session', () => {
  it('round-trips, validates, and matches by name+size+mtime+chunk size', () => {
    const st = mem(); const s = { uploadId: 'abcdefgh-1', fileName: 'a', fileSize: 5, lastModified: 7, chunkSize: 2 }
    saveSession(s, st); expect(loadSession(st)).toEqual(s)
    expect(matches(s, { name: 'a', size: 5, lastModified: 7 }, 2)).toBe(true)
    expect(matches(s, { name: 'a', size: 6, lastModified: 7 }, 2)).toBe(false)
    expect(matches(s, { name: 'a', size: 5, lastModified: 7 }, 3)).toBe(false)
    clearSession(st); expect(loadSession(st)).toBeNull()
    for (const bad of ['{x', 'null', '[]', JSON.stringify({ ...s, uploadId: '../x' }), JSON.stringify({ ...s, chunkSize: 0 }), JSON.stringify({ ...s, fileSize: 'big' })]) {
      st.setItem('chunkup:session:v1', bad); expect(loadSession(st)).toBeNull()
    }
  })
})

describe('useUploader', () => {
  const make = (server: ReturnType<typeof fakeServer>, st = mem(), extra = {}) =>
    renderHook(() => useUploader(server.api, { chunkSize: 10, concurrency: 3, retry: noWait, store: st, newId: () => 'upload-0001', ...extra }))

  it('uploads every chunk with at most 3 in flight, verifies, and clears the saved session', async () => {
    const server = fakeServer({ latency: 4 }); const st = mem(); const { result } = make(server, st)
    await act(async () => { await result.current.start(file(95)) })
    expect(result.current.state.phase).toBe('done'); expect(result.current.state.chunks).toHaveLength(10)
    expect(server.maxInFlight()).toBe(3); expect([...server.log].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(result.current.result?.size).toBe(95); expect(st.getItem('chunkup:session:v1')).toBeNull()
  })

  it('retries a flaky chunk and still completes, counting the retries', async () => {
    const server = fakeServer({ failOn: (i, attempt) => (i === 3 && attempt < 3 ? 503 : null) }); const { result } = make(server)
    await act(async () => { await result.current.start(file(50)) })
    expect(result.current.state.phase).toBe('done'); expect(result.current.state.retries).toBe(2); expect(server.attempts.get(3)).toBe(3)
  })

  it('a permanently failing chunk ends in "failed" while the others finish; Resume sends only that chunk', async () => {
    let healthy = false
    const server = fakeServer({ failOn: (i) => (i === 2 && !healthy ? 500 : null) }); const { result } = make(server)
    await act(async () => { await result.current.start(file(50)) })
    expect(result.current.state.phase).toBe('failed'); expect(result.current.state.chunks.filter((c) => c === 'done')).toHaveLength(4)
    expect(result.current.state.chunks[2]).toBe('failed')
    healthy = true; server.log.length = 0
    await act(async () => { await result.current.resume() })
    expect(server.log).toEqual([2]); expect(result.current.state.phase).toBe('done')
  })

  it('a 4xx is not retried: one attempt, then failed', async () => {
    const server = fakeServer({ failOn: (i) => (i === 0 ? 413 : null) }); const { result } = make(server)
    await act(async () => { await result.current.start(file(30)) })
    expect(server.attempts.get(0)).toBe(1); expect(result.current.state.phase).toBe('failed')
  })

  it('pause aborts in-flight work, and resume sends only what the server is missing', async () => {
    const server = fakeServer({ latency: 30 }); const { result } = make(server)
    let p!: Promise<void>
    act(() => { p = result.current.start(file(200)) })           // 20 chunks
    await waitFor(() => expect(server.log.length).toBeGreaterThanOrEqual(3))
    act(() => result.current.pause()); await act(async () => { await p })
    expect(result.current.state.phase).toBe('paused'); expect(result.current.state.chunks).not.toContain('uploading')
    const before = [...server.log]; expect(before.length).toBeLessThan(20)
    server.log.length = 0
    await act(async () => { await result.current.resume() })
    expect(result.current.state.phase).toBe('done')
    expect(server.log.some((i) => before.includes(i))).toBe(false)          // nothing already stored was sent again
    expect(new Set([...before, ...server.log]).size).toBe(20)
  })

  it('RESUME AFTER RELOAD: a fresh hook + the same file reuses the uploadId and sends only the gaps', async () => {
    const server = fakeServer(); const st = mem(); const f = file(100)
    const a = make(server, st)
    server.store.set('upload-0001', new Map([[0, 10], [1, 10], [2, 10], [5, 10]]))      // 4 chunks arrived before "the crash"
    saveSession({ uploadId: 'upload-0001', fileName: f.name, fileSize: f.size, lastModified: f.lastModified, chunkSize: 10 }, st)
    a.unmount()
    const b = make(server, st, { newId: () => 'SHOULD-NOT-BE-USED' })
    expect(b.result.current.saved?.fileName).toBe('a.bin')
    await act(async () => { await b.result.current.start(f) })
    expect([...server.log].sort((x, y) => x - y)).toEqual([3, 4, 6, 7, 8, 9])
    expect(b.result.current.state.uploadId).toBe('upload-0001'); expect(b.result.current.state.phase).toBe('done')
  })

  it('a different file does not inherit the old session', async () => {
    const server = fakeServer(); const st = mem(); const ids = ['first-0001', 'second-002']
    saveSession({ uploadId: 'old-session-1', fileName: 'other.bin', fileSize: 5, lastModified: 1, chunkSize: 10 }, st)
    const { result } = make(server, st, { newId: () => ids.shift()! })
    await act(async () => { await result.current.start(file(30)) })
    expect(result.current.state.uploadId).toBe('first-0001')
  })

  it("server forgot chunks it acknowledged: complete() says 409, so it re-asks and re-sends only the gaps", async () => {
    const server = fakeServer(); const { result } = make(server)
    const realComplete = server.api.complete; let first = true
    server.api.complete = async (...a) => { if (first) { first = false; server.store.get('upload-0001')!.delete(4); throw new HttpError(409) } return realComplete(...a) }
    await act(async () => { await result.current.start(file(60)) })
    expect(result.current.state.phase).toBe('done'); expect(server.log.filter((i) => i === 4)).toHaveLength(2)
  })

  it('refuses a file that needs more chunks than the server allows, and rejects a dead status endpoint cleanly', async () => {
    const server = fakeServer(); const { result } = make(server, mem(), { chunkSize: 1 })
    await act(async () => { await result.current.start(file(10_001)) })
    expect(result.current.error).toMatch(/limit is 10000/); expect(result.current.state.phase).toBe('idle')
    const down = fakeServer(); down.api.received = async () => { throw new HttpError(500) }
    const r2 = make(down)
    await act(async () => { await r2.result.current.start(file(30)) })
    expect(r2.result.current.state.phase).toBe('failed'); expect(r2.result.current.error).toMatch(/500/)
  })

  it('cancel clears everything; unmount aborts in-flight requests', async () => {
    const server = fakeServer({ latency: 40 }); const st = mem(); const { result, unmount } = make(server, st)
    let p!: Promise<void>
    act(() => { p = result.current.start(file(100)) })
    await waitFor(() => expect(result.current.state.phase).toBe('running'))
    act(() => result.current.cancel()); await act(async () => { await p })
    expect(result.current.state.phase).toBe('idle'); expect(st.getItem('chunkup:session:v1')).toBeNull()
    const second = make(server, mem()); let q!: Promise<void>
    act(() => { q = second.result.current.start(file(100)) }); await waitFor(() => expect(second.result.current.state.phase).toBe('running'))
    second.unmount(); await q
    const sent = server.log.length; await new Promise((r) => setTimeout(r, 120)); expect(server.log.length).toBe(sent)   // nothing kept uploading
    void unmount
  })
})
