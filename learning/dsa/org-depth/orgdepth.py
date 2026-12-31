"""Tree diameter and maximum path sum on an N-ary tree, by one post-order DFS each (iterative: deep org charts are fine)."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Node:
    name: str
    score: int = 0
    children: list["Node"] = field(default_factory=list)


def _post_order(root: Node) -> list[Node]:
    out: list[Node] = []
    stack = [root]
    while stack:
        n = stack.pop()
        out.append(n)
        stack.extend(n.children)
    out.reverse()  # children before parents
    return out


def _chain(start: Node, nxt: dict[int, Node | None]) -> list[str]:
    out = []
    cur: Node | None = start
    while cur is not None:
        out.append(cur.name)
        cur = nxt[id(cur)]
    return out


def diameter(root: Node) -> tuple[int, list[str]]:
    """(edges on the longest path between any two nodes, names along it).
    Each node keeps only its height and a pointer to its tallest child (O(n) total); the path is rebuilt once at the end."""
    height: dict[int, int] = {}  # nodes on the longest downward chain starting here
    tall: dict[int, Node | None] = {}  # tallest child
    best = (1, root, None, None)  # (nodes on path, top node, tallest child, second-tallest child)
    for n in _post_order(root):
        first = second = None
        for c in n.children:
            if first is None or height[id(c)] > height[id(first)]:
                first, second = c, first
            elif second is None or height[id(c)] > height[id(second)]:
                second = c
        height[id(n)] = 1 + (height[id(first)] if first else 0)
        tall[id(n)] = first
        size = 1 + (height[id(first)] if first else 0) + (height[id(second)] if second else 0)
        if size > best[0]:
            best = (size, n, first, second)
    size, top, first, second = best
    left = _chain(second, tall)[::-1] if second else []
    right = _chain(first, tall) if first else []
    return size - 1, left + [top.name] + right


def max_path_sum(root: Node) -> tuple[int, list[str]]:
    """(largest total score of any non-empty path, names along it). Negative branches are dropped.
    Same O(n) shape as `diameter`: each node keeps its best downward gain and the child that achieves it."""
    gain: dict[int, int] = {}
    pick: dict[int, Node | None] = {}
    best = (root.score, root, None, None)
    for n in _post_order(root):
        first = second = None
        for c in n.children:
            if gain[id(c)] <= 0:
                continue  # a non-positive branch can only hurt
            if first is None or gain[id(c)] > gain[id(first)]:
                first, second = c, first
            elif second is None or gain[id(c)] > gain[id(second)]:
                second = c
        gain[id(n)] = n.score + (gain[id(first)] if first else 0)
        pick[id(n)] = first
        total = gain[id(n)] + (gain[id(second)] if second else 0)
        if total > best[0]:
            best = (total, n, first, second)
    total, top, first, second = best
    left = _chain(second, pick)[::-1] if second else []
    right = _chain(first, pick) if first else []
    return total, left + [top.name] + right


def _parents_and_depths(root: Node) -> tuple[dict[int, Node | None], dict[int, int], list[Node]]:
    parent: dict[int, Node | None] = {id(root): None}
    depth = {id(root): 0}
    nodes = []
    stack = [root]
    while stack:
        n = stack.pop()
        nodes.append(n)
        for c in n.children:
            parent[id(c)] = n
            depth[id(c)] = depth[id(n)] + 1
            stack.append(c)
    return parent, depth, nodes


def brute_force_diameter(root: Node) -> int:
    """Oracle: for every pair, walk up to a common ancestor (O(n^2 * depth))."""
    parent, depth, nodes = _parents_and_depths(root)
    best = 0
    for i, a in enumerate(nodes):
        for b in nodes[i:]:
            x, y, d = a, b, 0
            while x is not y:
                if depth[id(x)] >= depth[id(y)]:
                    x = parent[id(x)]  # type: ignore[assignment]
                else:
                    y = parent[id(y)]  # type: ignore[assignment]
                d += 1
            best = max(best, d)
    return best


def brute_force_max_path_sum(root: Node) -> int:
    """Oracle: sum of scores along the tree path between every pair of nodes (including a node with itself)."""
    parent, depth, nodes = _parents_and_depths(root)
    best = None
    for i, a in enumerate(nodes):
        for b in nodes[i:]:
            x, y = a, b
            total = 0
            while x is not y:
                if depth[id(x)] >= depth[id(y)]:
                    total += x.score
                    x = parent[id(x)]  # type: ignore[assignment]
                else:
                    total += y.score
                    y = parent[id(y)]  # type: ignore[assignment]
            total += x.score  # the meeting node
            best = total if best is None else max(best, total)
    assert best is not None
    return best


def render(root: Node) -> str:
    lines: list[str] = []
    stack = [(root, 0)]
    while stack:
        n, d = stack.pop()
        lines.append(f"{'  ' * d}{n.name} ({n.score})")
        stack.extend((c, d + 1) for c in reversed(n.children))
    return "\n".join(lines)
