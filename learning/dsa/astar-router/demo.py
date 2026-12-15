import random

from astar import astar, dijkstra, render


def random_grid(n: int, wall_p: float, rng: random.Random, start, goal):
    g = [[1 if rng.random() < wall_p else 0 for _ in range(n)] for _ in range(n)]
    g[start[0]][start[1]] = g[goal[0]][goal[1]] = 0
    return g


def main() -> None:
    rng = random.Random(5)
    n, start, goal = 20, (10, 2), (10, 17)
    while True:
        grid = random_grid(n, 0.22, rng, start, goal)
        d, a = dijkstra(grid, start, goal), astar(grid, start, goal)
        if d.path:
            break
    for name, res in (("Dijkstra", d), ("A*", a)):
        print(f"\n{name}: path cost {res.cost}, expanded {len(res.expanded)} cells")
        print(render(grid, start, goal, res))

    ratios, tot_d, tot_a, runs = [], 0, 0, 0
    for _ in range(300):
        grid = random_grid(n, 0.25, rng, (0, 0), (n - 1, n - 1))
        d, a = dijkstra(grid, (0, 0), (n - 1, n - 1)), astar(grid, (0, 0), (n - 1, n - 1))
        if d.path:
            runs += 1
            tot_d += len(d.expanded)
            tot_a += len(a.expanded)
    print(f"\n{runs} solvable 20x20 grids (25% walls, corner to corner): "
          f"Dijkstra avg {tot_d/runs:.0f} expansions, A* avg {tot_a/runs:.0f} ({1 - tot_a/tot_d:.0%} fewer)")

    big = [[0] * 100 for _ in range(100)]
    d, a = dijkstra(big, (50, 10), (50, 90)), astar(big, (50, 10), (50, 90))
    print(f"empty 100x100, straight line of 80: Dijkstra {len(d.expanded)}, A* {len(a.expanded)} expansions")


if __name__ == "__main__":
    main()
