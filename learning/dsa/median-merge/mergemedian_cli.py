"""python mergemedian_cli.py a.txt b.txt   : median latency across two sorted server logs, one number per line.

The merged list is never built. Memory is just the two inputs (and a real log would be read lazily; see README)."""
import sys

from medianmerge import median_bruteforce, median_sorted_arrays

MAX_LINES = 5_000_000


def read(path: str) -> list[float]:
    out = []
    with open(path, encoding="utf8") as f:
        for n, line in enumerate(f, 1):
            if n > MAX_LINES:
                sys.exit(f"{path}: more than {MAX_LINES} lines")
            line = line.strip()
            if line:
                try:
                    out.append(float(line))
                except ValueError:
                    sys.exit(f"{path}:{n}: not a number: {line!r}")
    return out


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    a, b = read(sys.argv[1]), read(sys.argv[2])
    try:
        med = median_sorted_arrays(a, b)
    except ValueError as e:
        sys.exit(f"error: {e}")
    print(f"median of {len(a)} + {len(b)} values: {med:g}")
    if len(a) + len(b) <= 2_000_000:
        assert med == median_bruteforce(a, b), "internal check failed"


if __name__ == "__main__":
    main()
