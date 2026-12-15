"""ShrinkIt: a Huffman file compressor.

  python shrinkit.py compress   in.txt  out.huf [--force]
  python shrinkit.py decompress out.huf back.txt [--force]
  python shrinkit.py stats      in.txt          (sizes, entropy bound, average code length)
"""
import argparse
import os
import sys

from huffman import (HuffmanError, average_code_length, compress, decompress, entropy_bits_per_symbol, MAX_INPUT)


def read(path: str) -> bytes:
    if os.path.getsize(path) > MAX_INPUT:
        sys.exit(f"{path}: larger than {MAX_INPUT} bytes")
    with open(path, "rb") as f:
        return f.read()


def write(path: str, data: bytes, force: bool) -> None:
    if os.path.exists(path) and not force:
        sys.exit(f"{path} exists; pass --force to overwrite")
    with open(path, "wb") as f:
        f.write(data)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("command", choices=["compress", "decompress", "stats"])
    p.add_argument("src"); p.add_argument("dst", nargs="?")
    p.add_argument("--force", action="store_true")
    a = p.parse_args()
    data = read(a.src)
    if a.command == "stats":
        h, avg = entropy_bits_per_symbol(data), average_code_length(data)
        packed = len(compress(data))
        print(f"{a.src}: {len(data)} bytes -> {packed} bytes ({packed / max(len(data), 1):.1%}, includes header)")
        print(f"  entropy {h:.3f} bits/byte (the theoretical floor for this model) | Huffman average {avg:.3f} bits/byte | raw 8")
        return
    if not a.dst:
        p.error("dst is required")
    try:
        out = compress(data) if a.command == "compress" else decompress(data)
    except HuffmanError as e:
        sys.exit(f"error: {e}")
    write(a.dst, out, a.force)
    print(f"{a.command}: {len(data)} -> {len(out)} bytes ({len(out) / max(len(data), 1):.1%})")


if __name__ == "__main__":
    main()
