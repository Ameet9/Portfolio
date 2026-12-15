"""python cli.py lines FILE            duplicate lines
   python cli.py kgrams FILE -k 40    repeated 40-char chunks
   python cli.py search FILE PATTERN"""
import argparse
import sys

from rolling import duplicate_kgrams, duplicate_lines, search

MAX_BYTES = 50 * 1024 * 1024


def read(path: str) -> str:
    with open(path, encoding="utf-8", errors="replace") as f:
        data = f.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("file larger than 50 MiB")
    return data


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("lines").add_argument("file")
    g = sub.add_parser("kgrams"); g.add_argument("file"); g.add_argument("-k", type=int, default=40); g.add_argument("--top", type=int, default=10)
    s = sub.add_parser("search"); s.add_argument("file"); s.add_argument("pattern")
    a = ap.parse_args(argv)
    try:
        text = read(a.file)
        if a.cmd == "lines":
            lines = text.splitlines()
            groups = [g for g in duplicate_lines(lines) if lines[g[0]].strip()]
            for g in groups:
                print(f"{len(g)}x {[i + 1 for i in g]}: {lines[g[0]][:70]!r}")
            print(f"{len(groups)} duplicated line groups")
        elif a.cmd == "kgrams":
            d = duplicate_kgrams(text, a.k)
            for t, pos in sorted(d.items(), key=lambda kv: -len(kv[1]))[: a.top]:
                print(f"{len(pos)}x at {pos[:6]}: {t!r}")
            print(f"{len(d)} repeated {a.k}-grams")
        else:
            pos = search(text, a.pattern)
            print(f"{len(pos)} match(es): {pos[:20]}")
    except (OSError, ValueError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
