import { memo, useDeferredValue, useEffect, useMemo, useState, useTransition } from 'react'
import { burn, filterItems, type Item } from './data'

export type Mode = 'naive' | 'deferred' | 'transition'

interface ListProps {
  items: readonly Item[]
  query: string
  rowCost: number
  onCommit?: (query: string) => void
}

/** Memoised so it re-renders only when the query it is given actually changes. */
const ResultList = memo(function ResultList({ items, query, rowCost, onCommit }: ListProps) {
  const rows = useMemo(() => filterItems(items, query), [items, query])
  useEffect(() => {
    onCommit?.(query)
  })
  return (
    <ul aria-label="results" data-query={query}>
      {rows.map((it) => (
        <li key={it.id} data-cost={burn(rowCost) >= 0}>
          <strong>{it.name}</strong> — {it.description}
        </li>
      ))}
    </ul>
  )
})

interface Props {
  items: readonly Item[]
  mode: Mode
  rowCost?: number
  onListCommit?: (query: string) => void
}

export function SmoothFilter({ items, mode, rowCost = 200, onListCommit }: Props) {
  const [text, setText] = useState('') // urgent: bound to the <input>, must update on every keystroke
  const [query, setQuery] = useState('') // non-urgent copy used by 'transition' mode
  const [isPending, startTransition] = useTransition()
  const deferred = useDeferredValue(text)

  const listQuery = mode === 'naive' ? text : mode === 'deferred' ? deferred : query
  const stale = mode === 'deferred' ? deferred !== text : mode === 'transition' ? isPending : false

  function onChange(value: string) {
    setText(value)
    if (mode === 'transition') startTransition(() => setQuery(value))
  }

  return (
    <section>
      <label>
        Filter{' '}
        <input aria-label="filter" value={text} onChange={(e) => onChange(e.target.value)} />
      </label>
      <span role="status" aria-live="polite" style={{ marginLeft: 8, opacity: stale ? 1 : 0 }}>
        {stale ? 'updating…' : 'up to date'}
      </span>
      <ResultList items={items} query={listQuery} rowCost={rowCost} onCommit={onListCommit} />
    </section>
  )
}
