"""Plain BST vs AVL on sorted input, then the leaderboard.   python demo.py"""
import sys
import time

from ranktree import AVLTree, Leaderboard

sys.setrecursionlimit(10_000)


def main() -> None:
    plain, avl = AVLTree(balanced=False), AVLTree()
    for k in range(1, 6):
        plain.insert((k, "")); avl.insert((k, ""))
    print(f"insert 1..5 in order -> plain BST height {plain.height()}, AVL height {avl.height()}")

    n = 2000
    for name, make in (("plain BST", lambda: AVLTree(balanced=False)), ("AVL", AVLTree)):
        t, start = make(), time.perf_counter()
        for k in range(n):
            t.insert((k, ""))
        print(f"{name:>9}: {n} sorted inserts in {time.perf_counter() - start:.3f}s, height {t.height()}")

    lb = Leaderboard()
    for name, score in [("ana", 120), ("bo", 340), ("cy", 340), ("di", 90), ("ed", 500)]:
        lb.submit(name, score)
    lb.submit("di", 400)
    print("top 3:", lb.top(3), "| rank of cy:", lb.rank("cy"), "| rank 1:", lb.at_rank(1))


if __name__ == "__main__":
    main()
