"""python cli.py                 -> demo network
   python cli.py edges.txt       -> one 'a b' pair per line (blank lines and # comments ignored)"""
import sys

from netguard import analyze

DEMO = """
# two triangles joined by one link, plus a server hanging off the second triangle
web1 web2
web2 web3
web3 web1
web3 gateway
gateway db1
db1 db2
db2 db3
db3 db1
db3 backup
"""

MAX_LINES = 200_000


def parse(text: str) -> list[tuple[str, str]]:
    edges = []
    for n, line in enumerate(text.splitlines()[:MAX_LINES], 1):
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) != 2:
            raise ValueError(f"line {n}: expected 'a b', got {line!r}")
        edges.append((parts[0], parts[1]))
    return edges


def main() -> None:
    text = open(sys.argv[1], encoding="utf8").read() if len(sys.argv) > 1 else DEMO
    bridges, cut = analyze(parse(text))
    print("single points of failure")
    print("  links (bridges):  ", ", ".join(f"{a}-{b}" for a, b in bridges) or "none")
    print("  servers (cut vertices):", ", ".join(sorted(cut)) or "none")


if __name__ == "__main__":
    main()
