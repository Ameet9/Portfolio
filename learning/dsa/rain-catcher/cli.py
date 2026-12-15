"""python cli.py 0 1 0 2 1 0 1 3 2 1 2 1"""
import sys

from rain import render, two_pointer

if __name__ == "__main__":
    try:
        heights = [int(a) for a in sys.argv[1:]]
        total = two_pointer(heights)
    except ValueError as e:
        sys.exit(f"error: {e}")
    print(render(heights))
    print(f"trapped: {total}")
