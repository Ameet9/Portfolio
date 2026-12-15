# ShrinkIt: a Huffman-coding file compressor

Counts byte frequencies, builds an optimal prefix code with a min-heap, packs the encoded bits into real bytes, and restores the original exactly. Works on any file (it codes bytes, not characters).

```bash
python -m pytest -q                                   # 39 tests
python shrinkit.py compress   notes.txt notes.huf
python shrinkit.py decompress notes.huf back.txt
python shrinkit.py stats      notes.txt               # size, entropy floor, average code length
python bench.py
```
The CLI refuses to overwrite an existing output file without `--force`.

## How it works
1. **Frequencies** (`Counter`): common bytes should get short codes, like 'E' in Morse.
2. **Min-heap of `(freq, uid, node)`**: tuples compare element by element, so on a tie Python would compare two `Node` objects and raise `TypeError`; the unique increasing `uid` always decides first. Symbols are inserted in sorted order, so the same input always yields the same tree.
3. **Greedy merge:** pop the two rarest nodes, merge them under a new node with the summed frequency, push it back, until one root remains. n-1 merges x O(log n) per heap operation = **O(n log n)** in the alphabet size.
4. **Why greedy is optimal (exchange argument):** in an optimal tree the two rarest symbols can be assumed to be deepest siblings (swapping a rarer symbol down with a more common one deeper never increases total cost). Merging them into one pseudo-symbol and recursing is then safe. I also *check* it rather than only argue it: see Verified.
5. **Prefix-free:** every symbol sits at a leaf, and no leaf is an ancestor of another, so no code is a prefix of another. The decoder can emit the moment it reaches a leaf, with no lookahead.
6. **Packing:** codes are concatenated into an integer accumulator and flushed as whole bytes (never a string of `'0'`/`'1'` characters, which would be 8x bigger than the data it describes). The last byte is zero-padded, and the original length in the header says where the data ends.
7. **Canonical codes:** the file stores only each symbol's code **length** (2 bytes per distinct symbol), and both sides rebuild identical codes by sorting `(length, symbol)`. That replaces serializing a whole tree. The textbook tree-walk decoder is also implemented (`decode_with_tree`) and tested to agree.

File format: `"HUF1"` | original length u64 | symbol count u16 | (byte, length) pairs | packed bits.

## Verified
- **Round trip is byte-exact** for empty, single-byte, one repeated symbol, all 256 byte values, UTF-8 text, random binary, and 400 random inputs.
- **Optimality, by brute force:** for 150 random alphabets of 2-6 symbols, Huffman's total cost equals the minimum of `sum(freq x length)` over *every* length assignment satisfying Kraft's inequality.
- **Prefix-free and complete:** no code is a prefix of another; Kraft sum equals 1 exactly (no wasted code space). Average code length is always within [entropy, entropy + 1).
- Fibonacci-skewed frequencies produce the worst-case deep tree (depth n-1) and still round-trip.
- **Hostile input:** the decoder treats the file as untrusted: bad magic, truncation, duplicate or zero-length entries, lengths that violate Kraft, an absurd claimed length, a claimed length bigger than the payload could hold (blocks decompression bombs), trailing bytes, and non-zero padding all raise `HuffmanError`. 300 random single-bit flips of a valid file never produce any other exception type or a hang.

## Measured (`bench.py`, 100 KB-class inputs)
| data | entropy (bits/byte) | Huffman avg | Huffman file | ratio | zlib -9 |
|---|---|---|---|---|---|
| Zipf-ish English-like words (158 KB) | 3.647 | 3.677 | 72,568 | **46.0%** | 42,700 |
| one character repeated (100 KB) | 0.000 | 1.000 | 12,516 | 12.5% | 121 |
| very skewed, 95% `a` (100 KB) | 0.425 | 1.140 | 14,284 | 14.3% | 7,185 |
| uniform random bytes (100 KB) | 7.998 | 8.000 | 100,526 | **100.5%** | 100,041 |
| already compressed (zlib output) | 7.994 | 8.000 | 43,226 | **101.2%** | 42,721 |

- **Data-dependent, exactly as claimed:** skewed text compresses to roughly half; random and already-compressed data cannot shrink and grow slightly (header + table).
- **Huffman's limit is visible:** it cannot spend less than 1 bit per symbol. The 95%-`a` file has an entropy of 0.425 bits/byte but Huffman pays 1.140. Arithmetic coding/ANS approach the entropy; Huffman is also blind to *repeats* (zlib wins by modelling both: LZ77 matches + Huffman), which is why a run of one character costs 12.5 KB here and 121 bytes in zlib.
- Tiny inputs grow (the 11-byte "abracadabra" becomes 27) because the header outweighs any saving.
- Speed (pure Python): about 0.06-0.1 s to encode and 0.1-0.3 s to decode 100-160 KB, so the per-bit decode loop is the slow part. Fine for a demo, not for large files.

## Related interview patterns
Connect-ropes / minimum-cost-to-merge-files / last-stone-weight use the same "merge the two smallest" heap loop. Huffman's twist is that the merge order *is* the answer (the tree).

## Limits
Static codes: the whole input must be read twice (count, then encode), so no streaming. The size cap is 256 MB. Code lengths are stored in one byte (a depth over 255 would need astronomically skewed counts). Not encryption, not for security-critical integrity: the format has no checksum, so corruption that still forms valid codes decodes to wrong bytes without an error.
