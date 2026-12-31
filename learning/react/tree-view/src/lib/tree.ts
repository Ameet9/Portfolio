export interface TreeNode {
  id: string
  name: string
  children?: TreeNode[] // present (even if empty) => folder
}

export interface Row {
  id: string
  depth: number
  node: TreeNode
  isFolder: boolean
  expanded: boolean
  posInSet: number // 1-based index among siblings (aria-posinset)
  setSize: number // number of siblings (aria-setsize)
  parentId: string | null
}

/** Deterministic PRNG so the 5 000-node dataset (and every test) is reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Random tree with exactly `count` nodes below the root list, folders at random depths up to maxDepth. */
export function generateTree(count: number, seed = 1, maxDepth = 8): TreeNode[] {
  const rnd = mulberry32(seed)
  const roots: TreeNode[] = []
  const folders: { node: TreeNode; depth: number }[] = []
  for (let i = 0; i < count; i++) {
    const parent = folders.length && rnd() < 0.92 ? folders[Math.floor(rnd() * folders.length)] : null
    const depth = parent ? parent.depth + 1 : 0
    const isFolder = depth < maxDepth && rnd() < 0.3
    const node: TreeNode = isFolder ? { id: `n${i}`, name: `folder-${i}`, children: [] } : { id: `n${i}`, name: `file-${i}.ts` }
    ;(parent ? parent.node.children! : roots).push(node)
    if (isFolder) folders.push({ node, depth })
  }
  return roots
}

export function countNodes(tree: TreeNode[]): number {
  let n = 0
  const stack = [...tree]
  while (stack.length) {
    const x = stack.pop()!
    n++
    if (x.children) stack.push(...x.children)
  }
  return n
}

/** Tree -> flat, windowable list. Children of collapsed folders are skipped. Iterative (deep trees can't overflow the stack). */
export function flattenVisibleTree(tree: TreeNode[], expanded: ReadonlySet<string>): Row[] {
  const rows: Row[] = []
  type Frame = { nodes: TreeNode[]; i: number; depth: number; parentId: string | null }
  const stack: Frame[] = [{ nodes: tree, i: 0, depth: 0, parentId: null }]
  while (stack.length) {
    const f = stack[stack.length - 1]
    if (f.i >= f.nodes.length) {
      stack.pop()
      continue
    }
    const node = f.nodes[f.i++]
    const isFolder = node.children !== undefined
    const isOpen = isFolder && expanded.has(node.id)
    rows.push({ id: node.id, depth: f.depth, node, isFolder, expanded: isOpen, posInSet: f.i, setSize: f.nodes.length, parentId: f.parentId })
    if (isOpen && node.children!.length) stack.push({ nodes: node.children!, i: 0, depth: f.depth + 1, parentId: node.id })
  }
  return rows
}

export function allFolderIds(tree: TreeNode[]): string[] {
  const out: string[] = []
  const stack = [...tree]
  while (stack.length) {
    const x = stack.pop()!
    if (x.children) {
      out.push(x.id)
      stack.push(...x.children)
    }
  }
  return out
}
