"""CircuitScout: find circular dependencies with Tarjan's strongly-connected-components algorithm.

A set of modules is circular iff it is a strongly connected component with >1 node, or a node that imports itself.
Tarjan runs in O(V+E). The implementation is ITERATIVE: a recursive one dies with RecursionError on a 5,000-module chain.
"""
from __future__ import annotations

import argparse
import ast
import json
import re
import sys
from collections import deque
from pathlib import Path

Graph = dict[str, list[str]]


def normalise(graph: Graph) -> Graph:
    """Add nodes that only appear as targets; dedupe edges, keep order deterministic."""
    out: Graph = {n: sorted(set(ts)) for n, ts in graph.items()}
    for ts in list(out.values()):
        for t in ts:
            out.setdefault(t, [])
    return out


def tarjan_scc(graph: Graph) -> list[list[str]]:
    graph = normalise(graph)
    index: dict[str, int] = {}
    low: dict[str, int] = {}
    on_stack: set[str] = set()
    stack: list[str] = []
    result: list[list[str]] = []
    counter = 0
    for root in sorted(graph):
        if root in index:
            continue
        work: list[tuple[str, int]] = [(root, 0)]            # (node, next-neighbour position): the explicit call stack
        while work:
            v, i = work.pop()
            if i == 0:
                index[v] = low[v] = counter
                counter += 1
                stack.append(v)
                on_stack.add(v)
            nbrs = graph[v]
            descended = False
            while i < len(nbrs):
                w = nbrs[i]
                i += 1
                if w not in index:
                    work.append((v, i))                       # resume v after w returns
                    work.append((w, 0))
                    descended = True
                    break
                if w in on_stack:
                    low[v] = min(low[v], index[w])
            if descended:
                continue
            if low[v] == index[v]:                            # v is the root of an SCC
                comp = []
                while True:
                    w = stack.pop()
                    on_stack.discard(w)
                    comp.append(w)
                    if w == v:
                        break
                result.append(sorted(comp))
            if work:                                          # propagate low-link to the parent
                parent = work[-1][0]
                low[parent] = min(low[parent], low[v])
    return result


def circular_groups(graph: Graph) -> list[list[str]]:
    g = normalise(graph)
    return sorted((c for c in tarjan_scc(g) if len(c) > 1 or c[0] in g[c[0]]), key=lambda c: (-len(c), c))


def example_cycle(graph: Graph, component: list[str]) -> list[str]:
    """One concrete cycle a -> b -> ... -> a inside a component (BFS, so the shortest from its first node)."""
    g = normalise(graph)
    members = set(component)
    start = component[0]
    prev: dict[str, str | None] = {}
    q: deque[str] = deque()
    for w in g[start]:
        if w in members and w not in prev:
            prev[w] = None
            q.append(w)
    while q:
        v = q.popleft()
        if v == start:
            path = [start]
            cur: str | None = start
            while True:
                cur = prev[cur]
                if cur is None:
                    break
                path.append(cur)
            return [start] + path[::-1][:-1] + [start] if len(path) > 1 else [start, start]
        for w in g[v]:
            if w in members and w not in prev:
                prev[w] = v
                q.append(w)
    return component + [component[0]]                         # unreachable for a true SCC


def brute_force_groups(graph: Graph) -> list[list[str]]:
    """Oracle: u,v are in the same group iff each reaches the other. O(V*(V+E)); only for tests/benchmarks."""
    g = normalise(graph)

    def reach(s: str) -> set[str]:
        seen, st = set(), [s]
        while st:
            x = st.pop()
            for y in g[x]:
                if y not in seen:
                    seen.add(y)
                    st.append(y)
        return seen
    r = {n: reach(n) for n in g}
    groups, done = [], set()
    for n in sorted(g):
        if n in done:
            continue
        comp = sorted({n} | {m for m in g if m in r[n] and n in r[m]})
        done.update(comp)
        if len(comp) > 1 or n in r[n]:
            groups.append(comp)
    return sorted(groups, key=lambda c: (-len(c), c))


# ── building a graph from source files ─────────────────────────────────────────────
JS_IMPORT = re.compile(r"""(?:import\s+(?:[^'"]*?\s+from\s+)?|export\s+[^'"]*?\s+from\s+|require\(\s*)['"](\.{1,2}/[^'"]*|\.{1,2})['"]""")
JS_EXT = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".vue")
SKIP_DIRS = {"node_modules", ".git", "__pycache__", "dist", "build", ".venv", "venv"}


def _walk(root: Path):
    for p in sorted(root.rglob("*")):
        if p.is_file() and not (set(p.relative_to(root).parts[:-1]) & SKIP_DIRS):
            yield p


def python_module_name(root: Path, p: Path) -> str:
    parts = list(p.relative_to(root).with_suffix("").parts)
    if parts[-1] == "__init__":
        parts.pop()
    return ".".join(parts)


def scan_python(root: Path) -> Graph:
    files = {python_module_name(root, p): p for p in _walk(root) if p.suffix == ".py"}
    g: Graph = {m: [] for m in files}
    for mod, p in files.items():
        try:
            tree = ast.parse(p.read_text(encoding="utf-8", errors="replace"))
        except SyntaxError:
            continue
        is_pkg = p.name == "__init__.py"
        pkg = mod.split(".") if is_pkg else mod.split(".")[:-1]
        for node in ast.walk(tree):
            targets: list[str] = []
            if isinstance(node, ast.Import):
                targets = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom):
                base = node.module or ""
                if node.level:
                    up = pkg[: len(pkg) - (node.level - 1)] if node.level - 1 <= len(pkg) else []
                    base = ".".join(up + ([node.module] if node.module else []))
                for a in node.names:                           # `from X import n`: module X.n if it exists, else X itself
                    sub = f"{base}.{a.name}" if base else a.name
                    targets.append(sub if sub in files else base)
            for t in targets:
                while t and t not in files:                   # 'a.b.c' may be an attribute of module 'a.b'
                    t = t.rpartition(".")[0]
                if t and t in files:
                    g[mod].append(t)
    return g


def scan_js(root: Path) -> Graph:
    files = {p.resolve(): p for p in _walk(root) if p.suffix in JS_EXT}
    name = {r: str(p.relative_to(root)).replace("\\", "/") for r, p in files.items()}
    g: Graph = {n: [] for n in name.values()}
    for r, p in files.items():
        for spec in JS_IMPORT.findall(p.read_text(encoding="utf-8", errors="replace")):
            base = (r.parent / spec).resolve()
            candidates = [base] + [Path(str(base) + e) for e in JS_EXT] + [base / ("index" + e) for e in JS_EXT]
            hit = next((c for c in candidates if c in name), None)
            if hit:
                g[name[r]].append(name[hit])
    return g


def scan(root: Path) -> Graph:
    g = scan_python(root)
    g.update(scan_js(root))
    return g


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="circuitscout", description="Report circular imports in a folder (Python and JS/TS).")
    ap.add_argument("path", help="folder to scan, or a .json file {module: [imports]}")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    a = ap.parse_args(argv)
    p = Path(a.path)
    if not p.exists():
        print(f"error: {p} does not exist", file=sys.stderr)
        return 2
    graph = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else scan(p)
    groups = circular_groups(graph)
    if a.json:
        print(json.dumps({"modules": len(normalise(graph)), "cycles": [{"members": c, "example": example_cycle(graph, c)} for c in groups]}, indent=2))
    elif not groups:
        print(f"No circular dependencies among {len(normalise(graph))} modules.")
    else:
        print(f"{len(groups)} circular group(s) among {len(normalise(graph))} modules:")
        for n, c in enumerate(groups, 1):
            print(f"\n  #{n}  {len(c)} module(s): {', '.join(c)}\n      e.g. {' -> '.join(example_cycle(graph, c))}")
    return 1 if groups else 0


if __name__ == "__main__":
    sys.exit(main())
