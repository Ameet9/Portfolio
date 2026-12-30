import { useState } from 'react'
import { useCursorSync } from '../lib/useCursorSync'
import { CursorLayer } from './CursorLayer'

const WS_URL = new URLSearchParams(location.search).get('ws') ?? 'ws://127.0.0.1:8471'

export function App() {
  const [name] = useState(() => new URLSearchParams(location.search).get('name') ?? undefined)
  const { status, cursors, selfId, move } = useCursorSync({ url: WS_URL, name })
  return (
    <main>
      <h1>CursorSync</h1>
      <p>Open this page in two windows and move your mouse over the box. <span data-testid="status">{status}</span>
        {' · '}<span data-testid="peers">{Object.keys(cursors).length}</span> other cursor(s){selfId ? ` · you are ${selfId.slice(0, 4)}` : ''}</p>
      <div className="stage" data-testid="stage"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
        }}>
        <CursorLayer cursors={cursors} />
      </div>
    </main>
  )
}
