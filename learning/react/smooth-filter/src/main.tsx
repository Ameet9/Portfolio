import { StrictMode, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { makeItems } from './data'
import { SmoothFilter, type Mode } from './SmoothFilter'

const MODES: { id: Mode; label: string }[] = [
  { id: 'naive', label: 'Naive (filter on every keystroke)' },
  { id: 'deferred', label: 'useDeferredValue' },
  { id: 'transition', label: 'useTransition' },
]

function App() {
  const items = useMemo(() => makeItems(10_000), [])
  const [mode, setMode] = useState<Mode>('naive')
  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: 720, margin: '0 auto' }}>
      <h1>SmoothFilter</h1>
      <fieldset>
        <legend>Mode</legend>
        {MODES.map((m) => (
          <label key={m.id} style={{ display: 'block' }}>
            <input type="radio" name="mode" checked={mode === m.id} onChange={() => setMode(m.id)} /> {m.label}
          </label>
        ))}
      </fieldset>
      <p>Type quickly in each mode: in naive mode the input itself stutters; in the other two it stays responsive while the list catches up.</p>
      <SmoothFilter key={mode} items={items} mode={mode} rowCost={2000} />
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
