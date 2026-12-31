import { useMemo, useState } from 'react'
import { allFolderIds, countNodes, generateTree } from '../lib/tree'
import { PlainTreeNode } from './PlainTree'
import { VirtualTree } from './VirtualTree'

export function App() {
  const tree = useMemo(() => generateTree(5000, 1), [])
  const [mode, setMode] = useState<'virtual' | 'plain'>('virtual')
  const [all, setAll] = useState(false)
  const folders = useMemo(() => allFolderIds(tree), [tree])
  return (
    <main>
      <h1>TreeView</h1>
      <p>{countNodes(tree)} nodes, {folders.length} folders.</p>
      <label><input type="radio" checked={mode === 'virtual'} onChange={() => setMode('virtual')} /> virtualised</label>{' '}
      <label><input type="radio" checked={mode === 'plain'} onChange={() => setMode('plain')} /> plain recursive (all expanded rows rendered)</label>{' '}
      <label><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> start expanded</label>
      {mode === 'virtual' ? (
        <VirtualTree key={String(all)} tree={tree} initiallyExpanded={all ? folders : []} />
      ) : (
        <div className="plain">{tree.map((n) => <PlainTreeNode key={n.id} node={n} />)}</div>
      )}
    </main>
  )
}
