import { useCallback, useMemo, useState } from 'react'
import { allFolderIds, flattenVisibleTree, type Row, type TreeNode } from './tree'

export interface TreeState {
  rows: Row[]
  expanded: ReadonlySet<string>
  toggle(id: string): void
  expand(id: string): void
  collapse(id: string): void
  expandAll(): void
  collapseAll(): void
  isExpanded(id: string): boolean
}

/** All tree state + the flatten step, so components only render rows. Immutable Set updates (new Set each time) so memo deps change. */
export function useTreeState(tree: TreeNode[], initiallyExpanded: Iterable<string> = []): TreeState {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(initiallyExpanded))
  const rows = useMemo(() => flattenVisibleTree(tree, expanded), [tree, expanded])
  const update = useCallback((fn: (s: Set<string>) => void) => setExpanded((prev) => { const n = new Set(prev); fn(n); return n }), [])
  return {
    rows,
    expanded,
    toggle: useCallback((id) => update((s) => (s.has(id) ? s.delete(id) : s.add(id))), [update]),
    expand: useCallback((id) => update((s) => s.add(id)), [update]),
    collapse: useCallback((id) => update((s) => s.delete(id)), [update]),
    expandAll: useCallback(() => setExpanded(new Set(allFolderIds(tree))), [tree]),
    collapseAll: useCallback(() => setExpanded(new Set()), []),
    isExpanded: useCallback((id) => expanded.has(id), [expanded]),
  }
}
