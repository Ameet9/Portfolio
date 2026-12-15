"""Smart log search: smallest block of lines containing every keyword.

  python cli.py app.log ERROR timeout "db-7"
  python cli.py app.log ERROR timeout retry --any 2     # at least 2 of the 3
"""
import argparse
import sys

from logwindow import search_lines

MAX_BYTES = 50 * 1024 * 1024


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("file")
    p.add_argument("keywords", nargs="+")
    p.add_argument("--any", type=int, dest="min_types", metavar="K", help="need only K of the keywords")
    a = p.parse_args(argv)
    try:
        with open(a.file, encoding="utf-8", errors="replace") as f:
            data = f.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            print(f"error: file larger than {MAX_BYTES // 2**20} MiB", file=sys.stderr)
            return 2
        lines = data.splitlines()
        span = search_lines(lines, a.keywords, a.min_types)
    except (OSError, ValueError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    if span is None:
        print("no block contains all keywords")
        return 1
    s, e = span
    print(f"lines {s + 1}-{e} ({e - s} lines):")
    for n in range(s, e):
        print(f"{n + 1:>6}  {lines[n]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
