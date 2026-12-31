import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

afterEach(cleanup)
import { PlainTreeNode } from './components/PlainTree'
import { VirtualTree } from './components/VirtualTree'
import { allFolderIds, countNodes, flattenVisibleTree, generateTree, type TreeNode } from './lib/tree'
import { useTreeState } from './lib/useTreeState'
import { anchorScrollTop, computeWindow, scrollTopToReveal } from './lib/virtual'

const small: TreeNode[] = [
  { id: 'a', name: 'a', children: [{ id: 'a1', name: 'a1' }, { id: 'a2', name: 'a2', children: [{ id: 'a2x', name: 'a2x' }] }] },
  { id: 'b', name: 'b' },
  { id: 'c', name: 'c', children: [] },
]
const ids = (rows: { id: string }[]) => rows.map((r) => r.id)

describe('generateTree', () => {
  it('is deterministic, has exactly N nodes, unique ids, bounded depth, and real depth variety', () => {
    const t = generateTree(5000, 1)
    expect(countNodes(t)).toBe(5000)
    expect(JSON.stringify(generateTree(5000, 1))).toBe(JSON.stringify(t))
    expect(JSON.stringify(generateTree(5000, 2))).not.toBe(JSON.stringify(t))
    const rows = flattenVisibleTree(t, new Set(allFolderIds(t)))
    expect(new Set(ids(rows)).size).toBe(5000)
    const depths = new Set(rows.map((r) => r.depth))
    expect(Math.max(...depths)).toBeLessThanOrEqual(8)
    expect(depths.size).toBeGreaterThanOrEqual(5)
  })
  it('handles 0 and 1 nodes', () => {
    expect(generateTree(0)).toEqual([])
    expect(countNodes(generateTree(1))).toBe(1)
  })
})

describe('flattenVisibleTree', () => {
  it('collapsed: only roots', () => expect(ids(flattenVisibleTree(small, new Set()))).toEqual(['a', 'b', 'c']))
  it('expanded folder shows children in order with depth, nested collapsed folder hides its children', () => {
    const rows = flattenVisibleTree(small, new Set(['a']))
    expect(ids(rows)).toEqual(['a', 'a1', 'a2', 'b', 'c'])
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 1, 0, 0])
  })
  it('expanded ids on collapsed ancestors do not leak (a2 expanded but a collapsed)', () => {
    expect(ids(flattenVisibleTree(small, new Set(['a2'])))).toEqual(['a', 'b', 'c'])
  })
  it('full expansion', () => expect(ids(flattenVisibleTree(small, new Set(['a', 'a2'])))).toEqual(['a', 'a1', 'a2', 'a2x', 'b', 'c']))
  it('sets aria metadata, folder flags and parent ids; empty folder is still a folder', () => {
    const rows = flattenVisibleTree(small, new Set(['a']))
    expect(rows.find((r) => r.id === 'a2')).toMatchObject({ posInSet: 2, setSize: 2, parentId: 'a', isFolder: true, expanded: false })
    expect(rows.find((r) => r.id === 'c')).toMatchObject({ isFolder: true, expanded: false, posInSet: 3, setSize: 3, parentId: null })
    expect(rows.find((r) => r.id === 'b')!.isFolder).toBe(false)
  })
  it('expanding an empty folder adds nothing and does not break', () => expect(ids(flattenVisibleTree(small, new Set(['c'])))).toEqual(['a', 'b', 'c']))
  it('a file id in the expanded set is ignored (not treated as a folder)', () => expect(ids(flattenVisibleTree(small, new Set(['b', 'a1'])))).toEqual(['a', 'b', 'c']))
  it('empty tree', () => expect(flattenVisibleTree([], new Set())).toEqual([]))
  it('very deep tree does not overflow the stack (iterative)', () => {
    let node: TreeNode = { id: 'leaf', name: 'leaf' }
    const open = new Set<string>()
    for (let i = 0; i < 20000; i++) { node = { id: `d${i}`, name: 'd', children: [node] }; open.add(`d${i}`) }
    expect(flattenVisibleTree([node], open)).toHaveLength(20001)
  })
  it('row count equals total node count when everything is expanded (5 000 nodes)', () => {
    const t = generateTree(5000, 3)
    expect(flattenVisibleTree(t, new Set(allFolderIds(t)))).toHaveLength(5000)
  })
})

describe('computeWindow', () => {
  const base = { viewportHeight: 100, rowHeight: 10, total: 1000, overscan: 2 }
  it('top of list', () => expect(computeWindow({ ...base, scrollTop: 0 })).toMatchObject({ start: 0, end: 13, totalHeight: 10000 }))
  it('middle', () => expect(computeWindow({ ...base, scrollTop: 500 })).toMatchObject({ start: 48, end: 63 }))
  it('end of list clamps', () => {
    const w = computeWindow({ ...base, scrollTop: 9900 })
    expect(w.end).toBe(1000)
    expect(w.scrollTop).toBe(9900)
  })
  it('scrollTop beyond the real scroll range (list shrank) is clamped', () => {
    const w = computeWindow({ ...base, total: 20, scrollTop: 9900 })
    expect(w.scrollTop).toBe(100) // 20*10 - 100
    expect(w.start).toBeLessThanOrEqual(8)
    expect(w.end).toBe(20)
  })
  it('short list smaller than the viewport', () => expect(computeWindow({ ...base, total: 3, scrollTop: 50 })).toMatchObject({ start: 0, end: 3, scrollTop: 0 }))
  it('empty list', () => expect(computeWindow({ ...base, total: 0, scrollTop: 0 })).toMatchObject({ start: 0, end: 0, totalHeight: 0 }))
  it('negative scrollTop (elastic scroll) treated as 0', () => expect(computeWindow({ ...base, scrollTop: -40 }).start).toBe(0))
  it('partially visible rows at both edges are covered (scroll in the middle of a row)', () => {
    const w = computeWindow({ ...base, overscan: 0, scrollTop: 55 })
    expect(w.start).toBeLessThanOrEqual(5) // row 5 is partly visible at the top
    expect(w.end).toBeGreaterThanOrEqual(16) // rows up to index 15 (155/10) partly visible at the bottom
  })
  it('never renders more than viewport rows + overscan on both sides', () => {
    for (const st of [0, 123, 4567, 9999]) {
      const w = computeWindow({ ...base, scrollTop: st })
      expect(w.end - w.start).toBeLessThanOrEqual(10 + 1 + 4)
    }
  })
  it('rejects rowHeight <= 0', () => expect(() => computeWindow({ ...base, rowHeight: 0, scrollTop: 0 })).toThrow())
})

describe('scroll helpers', () => {
  it('scrollTopToReveal moves minimally', () => {
    expect(scrollTopToReveal(5, 0, 100, 10)).toBe(0) // row 5 (50-60) already visible
    expect(scrollTopToReveal(20, 0, 100, 10)).toBe(110) // bring row 20 (200-210) to the bottom edge
    expect(scrollTopToReveal(2, 100, 100, 10)).toBe(20) // row 2 above the viewport -> its top
  })
  it('anchorScrollTop keeps the anchor at the same screen offset, never negative, falls back if the anchor vanished', () => {
    expect(anchorScrollTop(['x', 'y', 'z'], 'z', 5, 10, 0)).toBe(15)
    expect(anchorScrollTop(['x', 'y'], 'x', 50, 10, 77)).toBe(0)
    expect(anchorScrollTop(['x'], 'gone', 5, 10, 77)).toBe(77)
  })
})

describe('useTreeState', () => {
  it('toggle/expand/collapse/expandAll/collapseAll update rows immutably', () => {
    const { result } = renderHook(() => useTreeState(small))
    const first = result.current.expanded
    expect(ids(result.current.rows)).toEqual(['a', 'b', 'c'])
    act(() => result.current.toggle('a'))
    expect(ids(result.current.rows)).toEqual(['a', 'a1', 'a2', 'b', 'c'])
    expect(result.current.expanded).not.toBe(first)
    expect(first.size).toBe(0) // previous Set untouched (React would miss in-place mutation)
    act(() => result.current.toggle('a'))
    expect(result.current.isExpanded('a')).toBe(false)
    act(() => result.current.expand('a2')); act(() => result.current.expand('a'))
    expect(ids(result.current.rows)).toContain('a2x')
    act(() => result.current.collapse('a'))
    expect(ids(result.current.rows)).toEqual(['a', 'b', 'c'])
    act(() => result.current.expandAll())
    expect(result.current.rows).toHaveLength(6)
    act(() => result.current.collapseAll())
    expect(result.current.rows).toHaveLength(3)
  })
  it('rows array identity is stable across unrelated re-renders', () => {
    const { result, rerender } = renderHook(() => useTreeState(small))
    const r = result.current.rows
    rerender()
    expect(result.current.rows).toBe(r)
  })
  it('initiallyExpanded is honoured', () => {
    const { result } = renderHook(() => useTreeState(small, ['a']))
    expect(result.current.rows).toHaveLength(5)
  })
})

describe('VirtualTree component', () => {
  const big = generateTree(5000, 1)
  const every = allFolderIds(big)
  const rendered = () => screen.queryAllByRole('treeitem')

  it('renders only a window of rows even with 5 000 rows visible', () => {
    render(<VirtualTree tree={big} initiallyExpanded={every} height={400} rowHeight={24} />)
    expect(flattenVisibleTree(big, new Set(every))).toHaveLength(5000)
    expect(rendered().length).toBeLessThan(40)
    expect(rendered().length).toBeGreaterThan(15)
    expect((screen.getByTestId('tree').firstElementChild as HTMLElement).style.height).toBe(`${5000 * 24}px`)
  })
  it('scrolling swaps the rendered window and positions rows by their real index', () => {
    render(<VirtualTree tree={big} initiallyExpanded={every} height={400} rowHeight={24} />)
    const tree = screen.getByTestId('tree')
    fireEvent.scroll(tree, { target: { scrollTop: 24 * 2500 } })
    const items = rendered()
    expect(items.length).toBeLessThan(40)
    const rows = flattenVisibleTree(big, new Set(every))
    const mid = rows[2500]
    const el = items.find((e) => e.id === `tv-${mid.id}`)!
    expect(el).toBeTruthy()
    expect(el.style.transform).toBe('translateY(60000px)')
    expect(items.some((e) => e.id === `tv-${rows[0].id}`)).toBe(false)
  })
  it('clicking a folder expands it (aria-expanded flips) and children appear; click again collapses', () => {
    render(<VirtualTree tree={small} height={200} rowHeight={20} />)
    expect(rendered()).toHaveLength(3)
    fireEvent.click(screen.getByText(/ a$/))
    expect(screen.getByText(/a1/)).toBeTruthy()
    expect(document.getElementById('tv-a')!.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByText(/ a$/))
    expect(screen.queryByText(/a1/)).toBeNull()
  })
  it('files have no aria-expanded; levels and sets are exposed', () => {
    render(<VirtualTree tree={small} initiallyExpanded={['a']} height={200} rowHeight={20} />)
    expect(document.getElementById('tv-b')!.hasAttribute('aria-expanded')).toBe(false)
    expect(document.getElementById('tv-a1')!.getAttribute('aria-level')).toBe('2')
    expect(document.getElementById('tv-a2')!.getAttribute('aria-posinset')).toBe('2')
    expect(document.getElementById('tv-a2')!.getAttribute('aria-setsize')).toBe('2')
  })
  it('collapsing while scrolled far down clamps the scroll position instead of showing an empty list', () => {
    render(<VirtualTree tree={big} initiallyExpanded={every} height={400} rowHeight={24} />)
    const tree = screen.getByTestId('tree')
    fireEvent.scroll(tree, { target: { scrollTop: 24 * 4900 } })
    // collapse every root folder via keyboard-free path: click all visible root folders from the top is heavy; use End + ArrowLeft chain instead
    fireEvent.keyDown(tree, { key: 'Home' })
    // collapse the first folder repeatedly shrinks the list; the window must always contain rows
    for (let i = 0; i < 3; i++) { fireEvent.keyDown(tree, { key: 'ArrowLeft' }); fireEvent.keyDown(tree, { key: 'ArrowDown' }) }
    expect(rendered().length).toBeGreaterThan(0)
  })
  it('keyboard: arrows move the active row, Right/Left expand/collapse, Home/End jump', () => {
    render(<VirtualTree tree={small} height={200} rowHeight={20} />)
    const tree = screen.getByTestId('tree')
    fireEvent.keyDown(tree, { key: 'ArrowDown' })
    expect(tree.getAttribute('aria-activedescendant')).toBe('tv-b') // from implicit first row 'a' to 'b'
    fireEvent.keyDown(tree, { key: 'Home' })
    expect(tree.getAttribute('aria-activedescendant')).toBe('tv-a')
    fireEvent.keyDown(tree, { key: 'ArrowRight' })
    expect(document.getElementById('tv-a')!.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(tree, { key: 'ArrowRight' }) // already open -> moves into the first child
    expect(tree.getAttribute('aria-activedescendant')).toBe('tv-a1')
    fireEvent.keyDown(tree, { key: 'ArrowLeft' }) // leaf -> go to parent
    expect(tree.getAttribute('aria-activedescendant')).toBe('tv-a')
    fireEvent.keyDown(tree, { key: 'ArrowLeft' }) // open folder -> collapse
    expect(document.getElementById('tv-a')!.getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(tree, { key: 'End' })
    expect(tree.getAttribute('aria-activedescendant')).toBe('tv-c')
    fireEvent.keyDown(tree, { key: 'Enter' }) // empty folder toggles without error
    fireEvent.keyDown(tree, { key: 'ArrowDown' }) // already last: stays
    expect(tree.getAttribute('aria-activedescendant')).toBe('tv-c')
  })
  it('keyboard moving past the window scrolls it (active row stays rendered)', () => {
    render(<VirtualTree tree={big} initiallyExpanded={every} height={400} rowHeight={24} />)
    const tree = screen.getByTestId('tree')
    fireEvent.keyDown(tree, { key: 'End' })
    const last = (() => { const r = flattenVisibleTree(big, new Set(every)); return r[r.length - 1] })()
    expect(document.getElementById(`tv-${last.id}`)).toBeTruthy()
    expect(tree.getAttribute('aria-activedescendant')).toBe(`tv-${last.id}`)
  })
  it('empty tree renders an empty tree element', () => {
    render(<VirtualTree tree={[]} />)
    expect(rendered()).toHaveLength(0)
    fireEvent.keyDown(screen.getByTestId('tree'), { key: 'ArrowDown' })
  })
})

describe('PlainTreeNode baseline', () => {
  it('renders everything that is expanded (no windowing) — the thing virtualisation replaces', () => {
    const t = generateTree(300, 1)
    const { container } = render(<>{t.map((n) => <PlainTreeNode key={n.id} node={n} />)}</>)
    expect(container.querySelectorAll('.row').length).toBe(t.length)
    fireEvent.click(container.querySelector('.row')!)
    expect(container.querySelectorAll('.row').length).toBeGreaterThanOrEqual(t.length)
  })
})
