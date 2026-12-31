"""Trapping Rain Water II: water held by a 2D height map. Min-heap expansion from the border inward."""
from __future__ import annotations

import heapq
from collections.abc import Sequence


def trap_rain_water(heights: Sequence[Sequence[int]]) -> int:
    rows = len(heights)
    cols = len(heights[0]) if rows else 0
    if any(len(r) != cols for r in heights):
        raise ValueError("grid must be rectangular")
    if rows < 3 or cols < 3:
        return 0  # no interior cell
    seen = [[False] * cols for _ in range(rows)]
    heap: list[tuple[int, int, int]] = []
    for r in range(rows):
        for c in range(cols):
            if r in (0, rows - 1) or c in (0, cols - 1):
                heapq.heappush(heap, (heights[r][c], r, c))
                seen[r][c] = True
    total = 0
    while heap:
        level, r, c = heapq.heappop(heap)  # lowest wall on the current boundary
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and not seen[nr][nc]:
                seen[nr][nc] = True
                total += max(0, level - heights[nr][nc])
                heapq.heappush(heap, (max(level, heights[nr][nc]), nr, nc))
    return total


def water_depths(heights: Sequence[Sequence[int]]) -> list[list[int]]:
    """Per-cell water depth (same algorithm; used for the ASCII picture)."""
    rows, cols = len(heights), (len(heights[0]) if heights else 0)
    depth = [[0] * cols for _ in range(rows)]
    if rows < 3 or cols < 3:
        return depth
    seen = [[False] * cols for _ in range(rows)]
    heap: list[tuple[int, int, int]] = []
    for r in range(rows):
        for c in range(cols):
            if r in (0, rows - 1) or c in (0, cols - 1):
                heapq.heappush(heap, (heights[r][c], r, c)); seen[r][c] = True
    while heap:
        level, r, c = heapq.heappop(heap)
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and not seen[nr][nc]:
                seen[nr][nc] = True
                depth[nr][nc] = max(0, level - heights[nr][nc])
                heapq.heappush(heap, (max(level, heights[nr][nc]), nr, nc))
    return depth


def render(heights: Sequence[Sequence[int]]) -> str:
    d = water_depths(heights)
    return "\n".join("".join("." if x == 0 else str(min(x, 9)) for x in row) for row in d)


def brute_force(heights: Sequence[Sequence[int]]) -> int:
    """Oracle by fixpoint: start every cell at +inf water level (capped by max height); lower any interior cell
    to max(own height, min neighbour level) until nothing changes."""
    rows, cols = len(heights), (len(heights[0]) if heights else 0)
    if rows < 3 or cols < 3:
        return 0
    top = max(max(r) for r in heights)
    lvl = [[heights[r][c] if r in (0, rows - 1) or c in (0, cols - 1) else top for c in range(cols)] for r in range(rows)]
    changed = True
    while changed:
        changed = False
        for r in range(1, rows - 1):
            for c in range(1, cols - 1):
                m = min(lvl[r + 1][c], lvl[r - 1][c], lvl[r][c + 1], lvl[r][c - 1])
                new = max(heights[r][c], m)
                if new < lvl[r][c]:
                    lvl[r][c] = new
                    changed = True
    return sum(lvl[r][c] - heights[r][c] for r in range(rows) for c in range(cols))
