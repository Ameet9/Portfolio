"""Lowest Common Ancestor on a general (N-ary) org-chart tree.

Three approaches:
  * lca_path_to_root: walk up via manager pointers, compare chains. O(h) time/space.
  * lca_recursive:    needs only the root and child links. O(n) per query.
  * LcaIndex:         binary lifting; O(n log n) preprocessing, O(log n) per query.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(eq=False)
class Node:
    name: str
    manager: Node | None = None
    reports: list[Node] = field(default_factory=list)

    def add_report(self, name: str) -> Node:
        child = Node(name, manager=self)
        self.reports.append(child)
        return child


def build_org_chart() -> Node:
    """Hand-built chart so the right LCA answers are known in advance."""
    ceo = Node("CEO")
    eng = ceo.add_report("VP Eng")
    sales = ceo.add_report("VP Sales")
    be = eng.add_report("Backend Mgr")
    fe = eng.add_report("Frontend Mgr")
    be.add_report("Alice")
    be.add_report("Bob")
    fe.add_report("Carol")
    fe.add_report("Dan")
    em = sales.add_report("EMEA Mgr")
    em.add_report("Erin")
    sales.add_report("Frank")
    return ceo


def find(root: Node, name: str) -> Node | None:
    """Locate a node by name (DFS, iterative so deep trees don't hit recursion limits)."""
    stack = [root]
    while stack:
        node = stack.pop()
        if node.name == name:
            return node
        stack.extend(node.reports)
    return None


def path_to_root(node: Node) -> list[Node]:
    """Chain from ``node`` up to the root, inclusive."""
    path = []
    cur: Node | None = node
    while cur is not None:
        path.append(cur)
        cur = cur.manager
    return path


def lca_path_to_root(a: Node, b: Node) -> Node | None:
    """Reverse both chains so they start at the root and walk until they diverge.

    A node counts as its own ancestor (LCA(Alice, Backend Mgr) == Backend Mgr).
    Returns None when the nodes are in different trees.
    """
    pa, pb = path_to_root(a)[::-1], path_to_root(b)[::-1]
    lca = None
    for x, y in zip(pa, pb):
        if x is not y:
            break
        lca = x
    return lca


def lca_recursive(root: Node | None, a: Node, b: Node) -> Node | None:
    """Return value meaning at each call:
      * None   -> neither target is in this subtree
      * a node -> either a single target found below, or (if two children
                  reported hits) the LCA itself, which then bubbles up unchanged.
    Assumes both targets are in the tree under ``root``.
    """
    if root is None:
        return None
    if root is a or root is b:
        return root
    hits = [h for h in (lca_recursive(child, a, b) for child in root.reports) if h is not None]
    if len(hits) >= 2:
        return root
    return hits[0] if hits else None


class LcaIndex:
    """Binary lifting for many queries on a static tree."""

    def __init__(self, root: Node) -> None:
        self.index: dict[Node, int] = {}
        order: list[Node] = []
        depth: list[int] = []
        parent: list[int] = []
        stack = [(root, -1, 0)]
        while stack:  # iterative DFS; parents always appear before children
            node, par, d = stack.pop()
            self.index[node] = len(order)
            order.append(node)
            parent.append(par)
            depth.append(d)
            for child in reversed(node.reports):
                stack.append((child, self.index[node], d + 1))
        self.nodes, self.depth = order, depth
        n = len(order)
        self.levels = max(1, (n - 1).bit_length())
        self.up = [parent[:]]
        for k in range(1, self.levels):
            prev = self.up[k - 1]
            self.up.append([prev[prev[i]] if prev[i] != -1 else -1 for i in range(n)])

    def lca(self, a: Node, b: Node) -> Node:
        u, v = self.index[a], self.index[b]
        if self.depth[u] < self.depth[v]:
            u, v = v, u
        diff = self.depth[u] - self.depth[v]
        for k in range(self.levels):
            if diff >> k & 1:
                u = self.up[k][u]
        if u == v:
            return self.nodes[u]
        for k in reversed(range(self.levels)):
            if self.up[k][u] != self.up[k][v]:
                u, v = self.up[k][u], self.up[k][v]
        return self.nodes[self.up[0][u]]


def lca_bst(root, p: int, q: int):
    """BST special case: O(h), no recursion into both sides. Nodes have .val/.left/.right."""
    cur = root
    while cur is not None:
        if p < cur.val and q < cur.val:
            cur = cur.left
        elif p > cur.val and q > cur.val:
            cur = cur.right
        else:
            return cur
    return None


def describe(a: str, b: str, lca: Node | None) -> str:
    return f"closest shared manager of {a} and {b}: {lca.name if lca else 'none'}"


if __name__ == "__main__":
    import sys

    chart = build_org_chart()
    pairs = [("Alice", "Bob"), ("Alice", "Carol"), ("Alice", "Erin"), ("Alice", "Backend Mgr")]
    if len(sys.argv) == 3:
        pairs = [(sys.argv[1], sys.argv[2])]
    for x, y in pairs:
        a, b = find(chart, x), find(chart, y)
        if a is None or b is None:
            sys.exit(f"unknown employee: {x if a is None else y}")
        print(describe(x, y, lca_path_to_root(a, b)))
