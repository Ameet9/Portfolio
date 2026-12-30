import type { CursorMap } from '../lib/cursors'

/** Renders remote cursors. Names are text children (escaped by React), never HTML. */
export function CursorLayer({ cursors }: { cursors: CursorMap }) {
  return (
    <>
      {Object.values(cursors).map((c) => (
        <div key={c.id} className={c.idle ? 'cursor idle' : 'cursor'} data-testid="cursor"
          style={{ transform: `translate(${c.x * 100}cqw, ${c.y * 100}cqh)`, color: c.color }}>
          <svg width="16" height="20" viewBox="0 0 16 20" aria-hidden="true"><path d="M1 1l13 7-6 2-2 7z" fill="currentColor" /></svg>
          <span className="label" style={{ background: c.color }}>{c.name}</span>
        </div>
      ))}
    </>
  )
}
