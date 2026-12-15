import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { UploadApi } from '../lib/api'
import { chunkCount, DEFAULT_CHUNK_SIZE, MAX_CHUNKS, sliceChunk } from '../lib/chunks'
import { runPool } from '../lib/pool'
import { HttpError, isAbort, RetryOptions, withRetry } from '../lib/retry'
import { initialState, uploadReducer } from '../lib/reducer'
import { clearSession, loadSession, matches, saveSession, Session } from '../lib/session'

export interface UploaderOptions {
  chunkSize?: number
  concurrency?: number
  retry?: RetryOptions
  newId?: () => string
  store?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
}

const defaultId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `u-${Date.now()}-${Math.random().toString(16).slice(2)}`)

export function useUploader(api: UploadApi, opts: UploaderOptions = {}) {
  const { chunkSize = DEFAULT_CHUNK_SIZE, concurrency = 3, retry, newId = defaultId, store } = opts
  const [state, dispatch] = useReducer(uploadReducer, initialState)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ size: number; sha256: string } | null>(null)
  const [saved, setSaved] = useState<Session | null>(() => loadSession(store))
  const fileRef = useRef<File | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const uploadIdRef = useRef('')

  const retryOpts = useMemo<RetryOptions>(() => ({ ...retry }), [retry])

  const run = useCallback(async (file: File, uploadId: string, signal: AbortSignal) => {
    const total = chunkCount(file.size, chunkSize)
    try {
      for (let pass = 0; pass < 2; pass++) {                  // pass 2 only happens if the server turns out to be missing chunks
        const have = await withRetry(() => api.received(uploadId, signal), { ...retryOpts, signal })
        dispatch({ type: 'reconcile', received: have })      // client proposes, SERVER confirms
        const todo = Array.from({ length: total }, (_, i) => i).filter((i) => !have.includes(i))
        let failed = 0
        await runPool(todo, async (index) => {
          if (signal.aborted) return
          dispatch({ type: 'chunk', index, status: 'uploading' })
          try {
            await withRetry(() => api.uploadChunk(uploadId, index, sliceChunk(file, index, chunkSize), signal),
              { ...retryOpts, signal, onRetry: () => dispatch({ type: 'retry' }) })
            dispatch({ type: 'chunk', index, status: 'done' })
          } catch (e) {
            if (isAbort(e)) return                             // paused or cancelled: the 'pause' action puts it back to pending
            failed++
            dispatch({ type: 'chunk', index, status: 'failed' })
          }
        }, concurrency, signal)
        if (signal.aborted) return
        dispatch({ type: 'settle' })
        if (failed > 0) return                                 // phase 'failed'; Resume retries just those
        try {
          setResult(await api.complete(uploadId, total, file.size, signal))
          dispatch({ type: 'verified' })
          clearSession(store); setSaved(null)
          return
        } catch (e) {
          if (isAbort(e)) return
          if (pass === 1 || !(e instanceof HttpError && e.status === 409)) throw e
          // 409: the server disagrees that it has everything. Loop: ask again what it has, resend only the gaps.
        }
      }
    } catch (e) {
      if (isAbort(e)) return
      setError(e instanceof Error ? e.message : 'Upload failed')
      dispatch({ type: 'fail' })
    }
  }, [api, chunkSize, concurrency, retryOpts, store])

  const start = useCallback(async (file: File) => {
    abortRef.current?.abort()
    setError(null); setResult(null)
    const total = chunkCount(file.size, chunkSize)
    if (total > MAX_CHUNKS) { setError(`File needs ${total} chunks; the limit is ${MAX_CHUNKS}. Use a larger chunk size.`); return }
    const prior = loadSession(store)
    const reuse = matches(prior, file, chunkSize)
    const uploadId = reuse ? prior.uploadId : newId()
    saveSession({ uploadId, fileName: file.name, fileSize: file.size, lastModified: file.lastModified, chunkSize }, store)
    setSaved(null)
    fileRef.current = file; uploadIdRef.current = uploadId
    dispatch({ type: 'begin', uploadId, fileName: file.name, fileSize: file.size, chunkSize, total })
    const ctl = new AbortController(); abortRef.current = ctl
    await run(file, uploadId, ctl.signal)
  }, [chunkSize, newId, run, store])

  const pause = useCallback(() => { abortRef.current?.abort(); dispatch({ type: 'pause' }) }, [])

  const resume = useCallback(async () => {
    const file = fileRef.current
    if (!file) return
    setError(null)
    dispatch({ type: 'resume' })
    const ctl = new AbortController(); abortRef.current = ctl
    await run(file, uploadIdRef.current, ctl.signal)
  }, [run])

  const cancel = useCallback(() => {
    abortRef.current?.abort(); fileRef.current = null
    clearSession(store); setSaved(null); setError(null); setResult(null)
    dispatch({ type: 'reset' })
  }, [store])

  useEffect(() => () => abortRef.current?.abort(), [])          // unmounting must not leave requests running

  return { state, error, result, saved, start, pause, resume, cancel }
}
