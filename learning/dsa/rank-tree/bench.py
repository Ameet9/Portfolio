"""rank() via subtree sizes (O(log n)) vs an in-order walk (O(n)).   python bench.py"""
import time

from ranktree import Leaderboard


def main() -> None:
    for n in (1_000, 10_000, 100_000):
        lb = Leaderboard()
        for i in range(n):
            lb.submit(f"p{i}", (i * 7919) % 100_003)
        names = [f"p{i}" for i in range(0, n, max(1, n // 200))]
        t = time.perf_counter()
        for nm in names:
            lb.rank(nm)
        fast = (time.perf_counter() - t) / len(names)
        t = time.perf_counter()
        for nm in names[:5]:
            pos = next(i for i, (_, who) in enumerate(lb._tree.inorder()) if who == nm)  # the naive way
        slow = (time.perf_counter() - t) / 5
        print(f"n={n:>7,}  height={lb.height():>2}  rank O(log n): {fast*1e6:8.1f} us   in-order walk: {slow*1e6:10.1f} us")


if __name__ == "__main__":
    main()
