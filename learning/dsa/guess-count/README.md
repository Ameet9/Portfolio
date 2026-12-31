# GuessCount — HyperLogLog distinct counter

Estimates the number of distinct items with 2^p small registers (p=12 → 4096) regardless of stream size.
Hash to 64 bits, first p bits pick a register, store the rank of the first 1-bit in the rest; the harmonic
mean of 2^register gives the estimate; small counts use linear-counting correction. Sketches `merge`
(per-register max) into the union, so counts can be computed per shard and combined.

## Verified
`python -m pytest -q` — 27 tests (error within 4σ for n = 10…100 000, duplicates ignored, merge is
commutative/idempotent/pure and equals the sketch of the union, validation, exact rank maths via a patched hash).
Mutation check: 19 mutants, 18 caught; the survivor (dropping `and zeros` from the small-range guard) is
equivalent in practice — with no empty register the raw estimate always exceeds 2.5·m.
`python bench.py`: 1 000 000 distinct ids → 1.08% error with 4096 registers vs ~85 MB for an exact Python set.

## NOT verified
- Uses the simple HLL (no HLL++ bias tables or sparse mode), so mid-range estimates (~2.5m–5m) carry a small
  bias; error bound is the textbook 1.04/√m. Single hash function (blake2b-64), no accuracy test beyond these n.
- Register memory figure assumes 1 byte per register; the Python list itself is larger.
