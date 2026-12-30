import { useMemo, useState } from 'react'
import { NaiveList, Row, VirtualList } from './VirtualList'

export interface Item { id: number; name: string }
export const makeItems = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: i, name: `Item ${i}` }))

export function App() {
  const params = new URLSearchParams(location.search)
  const n = Math.min(Math.max(Number(params.get('n') ?? 50000) || 0, 0), 500000)
  const mode = params.get('mode') === 'naive' ? 'naive' : 'virtual'
  const items = useMemo(() => makeItems(n), [n])
  const [clicks, setClicks] = useState(0)
  const renderRow = (it: Item) => <Row id={it.id} name={it.name} />
  return (
    <main>
      <h1>WindowPane</h1>
      <p data-testid="mode">{mode} · {n.toLocaleString()} rows · <button onClick={() => setClicks((c) => c + 1)}>clicked {clicks}</button></p>
      {mode === 'naive'
        ? <NaiveList items={items} rowHeight={40} height={600} renderRow={renderRow} />
        : <VirtualList items={items} rowHeight={40} height={600} overscan={5} renderRow={renderRow} />}
    </main>
  )
}
