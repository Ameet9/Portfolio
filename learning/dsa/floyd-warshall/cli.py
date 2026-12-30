"""python cli.py                      demo mesh, prints the matrix, then answers queries
   python cli.py gateway ledger      shortest route + total latency between two services
   python cli.py --random 8 --seed 3 random mesh"""
import argparse
import random
import sys

from floyd import INF, NegativeCycleError, floyd_warshall

SERVICES = ["gateway", "auth", "users", "orders", "payments", "inventory", "ledger", "email"]
DEMO = [("gateway", "auth", 4), ("gateway", "orders", 12), ("auth", "users", 6), ("users", "orders", 3),
        ("orders", "payments", 9), ("orders", "inventory", 5), ("inventory", "payments", 2),
        ("payments", "ledger", 7), ("orders", "email", 20), ("users", "email", 8)]


def mesh(args):
    if args.random:
        n = args.random
        if not 2 <= n <= 60:
            sys.exit("--random must be between 2 and 60")
        rnd = random.Random(args.seed)
        names = [f"svc{i}" for i in range(n)]
        edges = {(rnd.randrange(n), rnd.randrange(n)): rnd.randint(1, 50) for _ in range(n * 2)}
        return names, [(u, v, w) for (u, v), w in edges.items() if u != v]
    idx = {s: i for i, s in enumerate(SERVICES)}
    return SERVICES, [(idx[a], idx[b], w) for a, b, w in DEMO]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src", nargs="?"); ap.add_argument("dst", nargs="?")
    ap.add_argument("--random", type=int); ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()
    names, edges = mesh(args)
    res = floyd_warshall(len(names), edges)
    if args.src and args.dst:
        for s in (args.src, args.dst):
            if s not in names:
                sys.exit(f"unknown service {s!r}; choose from {', '.join(names)}")
        u, v = names.index(args.src), names.index(args.dst)
        try:
            p = res.path(u, v)
        except NegativeCycleError as e:
            sys.exit(str(e))
        print("unreachable" if p is None else f"{' -> '.join(names[i] for i in p)}   total {res.dist[u][v]:g} ms")
        return
    w = max(len(n) for n in names) + 1
    print(" " * w + "".join(f"{n[:6]:>8}" for n in names))
    for i, n in enumerate(names):
        print(f"{n:<{w}}" + "".join(f"{'-' if res.dist[i][j] == INF else format(res.dist[i][j], 'g'):>8}" for j in range(len(names))))
    print("\nexample:", end=" ")
    u, v = 0, len(names) - 2
    p = res.path(u, v)
    print(" -> ".join(names[i] for i in p) + f"   total {res.dist[u][v]:g} ms" if p else "unreachable")


if __name__ == "__main__":
    main()
