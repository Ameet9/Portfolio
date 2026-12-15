"""Huffman coding on bytes: frequency count -> min-heap greedy merge -> prefix codes -> packed bits -> exact decode.

File format (all integers big-endian):
    "HUF1" | original_length: u64 | symbol_count: u16 | symbol_count x (byte value: u8, code length: u8) | packed bits
Only code LENGTHS are stored. Codes are rebuilt canonically (sorted by (length, byte value)), so the table is about
2 bytes per distinct symbol instead of a whole tree, and encoder and decoder agree by construction.
The packed bits are MSB-first with zero padding in the last byte; `original_length` says where the data really ends.
"""
from __future__ import annotations

import heapq
import itertools
import math
import struct
from collections import Counter
from dataclasses import dataclass

MAGIC = b"HUF1"
HEADER = struct.Struct(">4sQH")
MAX_INPUT = 256 * 1024 * 1024            # refuse absurd inputs/claims instead of exhausting memory


class HuffmanError(ValueError):
    """Raised for corrupt or hostile compressed data (the decoder never trusts the file)."""


@dataclass
class Node:
    freq: int
    symbol: int | None = None
    left: "Node | None" = None
    right: "Node | None" = None


def build_tree(freq: dict[int, int]) -> Node | None:
    """Greedy: repeatedly merge the two least frequent nodes. Heap entries are (freq, uid, node): tuples compare
    element by element, so on a frequency tie the unique, increasing uid decides and Python never has to compare
    two Node objects (which would raise TypeError)."""
    if not freq:
        return None
    uid = itertools.count()
    heap = [(f, next(uid), Node(f, s)) for s, f in sorted(freq.items())]       # sorted: identical input -> identical tree
    heapq.heapify(heap)
    while len(heap) > 1:
        f1, _, a = heapq.heappop(heap)
        f2, _, b = heapq.heappop(heap)
        heapq.heappush(heap, (f1 + f2, next(uid), Node(f1 + f2, None, a, b)))
    return heap[0][2]


def code_lengths(tree: Node | None) -> dict[int, int]:
    """Depth of each leaf. A lone symbol gets length 1 (the root IS the leaf, but it still needs a bit to be written)."""
    if tree is None:
        return {}
    if tree.symbol is not None:
        return {tree.symbol: 1}
    out: dict[int, int] = {}
    stack = [(tree, 0)]
    while stack:
        node, depth = stack.pop()
        if node.symbol is not None:
            out[node.symbol] = depth
        else:
            stack.append((node.right, depth + 1))        # type: ignore[arg-type]
            stack.append((node.left, depth + 1))         # type: ignore[arg-type]
    return out


def canonical_codes(lengths: dict[int, int]) -> dict[int, tuple[int, int]]:
    """symbol -> (code value, bit length), assigned in (length, symbol) order."""
    codes, code, prev = {}, 0, 0
    for sym, ln in sorted(lengths.items(), key=lambda kv: (kv[1], kv[0])):
        code <<= (ln - prev)
        codes[sym] = (code, ln)
        code += 1
        prev = ln
    return codes


def codes_from_tree(tree: Node | None) -> dict[int, str]:
    """The textbook table: walk the tree, left = 0, right = 1. (Human-readable; the file uses the canonical equivalent
    with the SAME lengths.)"""
    if tree is None:
        return {}
    if tree.symbol is not None:
        return {tree.symbol: "0"}
    table: dict[int, str] = {}
    stack = [(tree, "")]
    while stack:
        node, prefix = stack.pop()
        if node.symbol is not None:
            table[node.symbol] = prefix
        else:
            stack.append((node.right, prefix + "1"))     # type: ignore[arg-type]
            stack.append((node.left, prefix + "0"))      # type: ignore[arg-type]
    return table


def compress(data: bytes) -> bytes:
    if len(data) > MAX_INPUT:
        raise HuffmanError(f"input larger than {MAX_INPUT} bytes")
    freq = Counter(data)
    lengths = code_lengths(build_tree(freq))
    if any(l > 255 for l in lengths.values()):
        raise HuffmanError("code length does not fit the header")      # needs >= Fibonacci(255)-sized inputs; unreachable in practice
    codes = canonical_codes(lengths)
    table = b"".join(bytes((s, lengths[s])) for s in sorted(lengths))
    out = bytearray(HEADER.pack(MAGIC, len(data), len(lengths))) + table
    # Pack bits without ever building one giant string: flush whole bytes as soon as enough bits accumulate.
    acc, nbits = 0, 0
    for b in data:
        code, ln = codes[b]
        acc = (acc << ln) | code
        nbits += ln
        if nbits >= 4096:
            whole = nbits - nbits % 8
            out += (acc >> (nbits - whole)).to_bytes(whole // 8, "big")
            acc &= (1 << (nbits - whole)) - 1
            nbits -= whole
    if nbits:
        out += (acc << (-nbits % 8)).to_bytes((nbits + 7) // 8, "big")     # pad the last byte with zero bits
    return bytes(out)


def decompress(blob: bytes) -> bytes:
    if len(blob) < HEADER.size:
        raise HuffmanError("too short to be a HUF1 file")
    magic, n, nsym = HEADER.unpack_from(blob)
    if magic != MAGIC:
        raise HuffmanError("not a HUF1 file (bad magic)")
    if n > MAX_INPUT:
        raise HuffmanError("claimed length is implausibly large")
    if (n == 0) != (nsym == 0):
        raise HuffmanError("inconsistent header")
    pos = HEADER.size + 2 * nsym
    if nsym > 256 or len(blob) < pos:
        raise HuffmanError("truncated or invalid symbol table")
    lengths: dict[int, int] = {}
    for i in range(nsym):
        sym, ln = blob[HEADER.size + 2 * i], blob[HEADER.size + 2 * i + 1]
        if ln == 0 or sym in lengths:
            raise HuffmanError("invalid symbol table")
        lengths[sym] = ln
    if n == 0:
        if len(blob) != pos:
            raise HuffmanError("unexpected data after an empty payload")
        return b""
    # A valid prefix code satisfies the Kraft equality (= 1 for a full tree; a single symbol uses 1 of 2 slots).
    kraft = sum(2.0 ** -l for l in lengths.values()) if max(lengths.values()) < 1000 else 0
    if not ((nsym == 1 and lengths and next(iter(lengths.values())) == 1) or math.isclose(kraft, 1.0, rel_tol=0, abs_tol=1e-12)):
        raise HuffmanError("code lengths do not form a valid prefix code")
    payload = memoryview(blob)[pos:]
    if n > len(payload) * 8:
        raise HuffmanError("payload too short for the claimed length")   # every symbol needs >= 1 bit: blocks decompression bombs
    decode = {(ln, code): sym for sym, (code, ln) in canonical_codes(lengths).items()}
    max_len = max(lengths.values())
    out = bytearray()
    code = ln = used = 0                                  # `used` = bits consumed so far
    for byte in payload:
        for shift in range(7, -1, -1):
            code = (code << 1) | ((byte >> shift) & 1)
            ln += 1
            used += 1
            sym = decode.get((ln, code))
            if sym is not None:
                out.append(sym)
                code = ln = 0
                if len(out) == n:
                    # The rest must be only the zero padding of the final byte: no extra bytes, no stray 1 bits.
                    if (used + 7) // 8 != len(payload):
                        raise HuffmanError("unexpected data after the end of the payload")
                    if byte & ((1 << (-used % 8)) - 1):
                        raise HuffmanError("non-zero padding bits")
                    return bytes(out)
            elif ln >= max_len:
                raise HuffmanError("invalid bit sequence")
    raise HuffmanError("payload ended before the claimed length was decoded")


def decode_with_tree(bits: str, tree: Node | None, count: int) -> bytes:
    """The textbook decoder: walk the tree bit by bit, emit at a leaf, restart at the root."""
    if tree is None or count == 0:
        return b""
    if tree.symbol is not None:
        return bytes([tree.symbol]) * count
    out, node = bytearray(), tree
    for bit in bits:
        node = node.right if bit == "1" else node.left     # type: ignore[assignment]
        if node.symbol is not None:                         # type: ignore[union-attr]
            out.append(node.symbol)                          # type: ignore[union-attr]
            node = tree
            if len(out) == count:
                break
    return bytes(out)


def entropy_bits_per_symbol(data: bytes) -> float:
    n = len(data)
    return 0.0 if n == 0 else -sum(c / n * math.log2(c / n) for c in Counter(data).values())


def average_code_length(data: bytes) -> float:
    freq = Counter(data)
    lengths = code_lengths(build_tree(freq))
    return 0.0 if not data else sum(freq[s] * l for s, l in lengths.items()) / len(data)
