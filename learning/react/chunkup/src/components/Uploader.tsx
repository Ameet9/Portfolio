import { useMemo } from 'react'
import { httpApi } from '../lib/api'
import { allDone, doneCount, progress } from '../lib/reducer'
import { useUploader } from '../hooks/useUploader'

const MAX_CELLS = 600                                 // don't render 10,000 DOM nodes for a huge file
const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e3).toFixed(1)} kB`)

export function Uploader({ chunkSize }: { chunkSize?: number }) {
  const api = useMemo(() => httpApi(), [])
  const { state, error, result, saved, start, pause, resume, cancel } = useUploader(api, { chunkSize })
  const pct = Math.round(progress(state) * 100)
  const cells = state.chunks.slice(0, MAX_CELLS)
  const failed = state.chunks.filter((c) => c === 'failed').length

  return (
    <main style={{ maxWidth: 720, margin: '2rem auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1>ChunkUp</h1>
      {saved && state.phase === 'idle' && (
        <p role="note">Unfinished upload of <strong>{saved.fileName}</strong> ({fmt(saved.fileSize)}). Choose the same file again and only the missing chunks are sent.</p>
      )}
      <input type="file" aria-label="File to upload" disabled={state.phase === 'running'}
             onChange={(e) => { const f = e.target.files?.[0]; if (f) void start(f); e.target.value = '' }} />

      {state.phase !== 'idle' && (
        <section aria-live="polite">
          <p>{state.fileName} · {fmt(state.fileSize)} · {state.chunks.length} chunks of {fmt(state.chunkSize)}</p>
          <progress max={100} value={pct} aria-label="Upload progress" style={{ width: '100%' }} />
          <p data-testid="status">{pct}% · {doneCount(state)}/{state.chunks.length} chunks · phase: <strong>{state.phase}</strong>
            {state.retries > 0 && <> · {state.retries} retries</>}{failed > 0 && <> · {failed} failed</>}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }} aria-hidden="true">
            {cells.map((c, i) => <span key={i} title={`chunk ${i}: ${c}`} data-status={c}
              style={{ width: 10, height: 10, background: { pending: '#d0d5dd', uploading: '#f5a524', done: '#2e9d57', failed: '#d33' }[c] }} />)}
          </div>
          {state.chunks.length > MAX_CELLS && <small>showing the first {MAX_CELLS} chunks</small>}
          <p>
            {state.phase === 'running' && <button onClick={pause}>Pause</button>}
            {(state.phase === 'paused' || state.phase === 'failed') && <button onClick={() => void resume()}>{state.phase === 'failed' ? 'Retry failed chunks' : 'Resume'}</button>}
            {state.phase !== 'done' && <button onClick={cancel}>Cancel</button>}
            {state.phase === 'done' && <button onClick={cancel}>Upload another</button>}
          </p>
        </section>
      )}
      {error && <p role="alert" style={{ color: '#b3261e' }}>{error}</p>}
      {allDone(state) && result && state.phase === 'done' && (
        <p data-testid="verified">Server verified {fmt(result.size)}. SHA-256 <code>{result.sha256}</code></p>
      )}
    </main>
  )
}
