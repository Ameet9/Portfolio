import { useState } from 'react'
import type { TreeNode } from '../lib/tree'

/** Step 1 baseline: recursive, local state per node, renders EVERYTHING that is expanded. Fine for small trees, the thing virtualization replaces. */
export function PlainTreeNode({ node, depth = 0 }: { node: TreeNode; depth?: number }) {
  const [open, setOpen] = useState(false)
  const isFolder = node.children !== undefined
  return (
    <div>
      <div className="row" style={{ paddingLeft: depth * 16 }} onClick={() => isFolder && setOpen(!open)}>
        {isFolder ? (open ? '▾ 📂' : '▸ 📁') : '📄'} {node.name}
      </div>
      {open && node.children?.map((c) => <PlainTreeNode key={c.id} node={c} depth={depth + 1} />)}
    </div>
  )
}
