# Bloom filter from scratch: a duplicate-username checker

"Definitely not seen" or "probably seen", never a false "no", in fixed memory.

```bash
pytest          # 24 tests
python demo.py
```

## How it works (`bloom.py`)
- **Bits by hand**: a `bytearray`; `_set_bit(pos)` is `bits[pos >> 3] |= 1 << (pos & 7)`, `_get_bit` shifts and masks.
- **k positions from two hashes** (Kirsch-Mitzenmacher): `pos_i = (h1 + i*h2) % m`, with `h1` from MD5 and `h2` from SHA-256. `h2` is forced odd so it can't be 0 mod a power-of-two `m`, which would collapse all k positions to one.
- `add` sets the k bits; `in` returns `False` the moment any bit is 0. A 0 proves the item was never added (bits are never cleared); all-1s can come from other items overlapping, hence false positives.
- `optimal_params(n, p)`: `m = -n ln p / (ln 2)^2`, `k = (m/n) ln 2`. `estimated_items()` inverts the fill ratio to estimate how many items went in.
- `CountingBloomFilter` replaces bits with counters (saturating at 255, never wrapping) so removal works; it only removes things that look present. It still can't safely remove an item that was a false positive, so callers must remove only what they added.

## Result (n = 5,000 usernames, 100,000 never-added probes)
Sized for 1%: m = 47,926 bits (5,991 bytes), k = 7. A Python `set` of the same strings is about 780 KB.
```
added names reported taken: 5000/5000
never-added names wrongly "taken": 1055/100000 = 1.05%   e.g. free000150, free000190, free000217
```
| m (bits) | k | theory | measured |
|---|---|---|---|
| 47,926 | 7 | 1.00% | 1.06% |
| 95,852 (2x m) | 7 | 0.025% | 0.035% |
| 23,963 (m/2) | 7 | 15.7% | 16.5% |
| 47,926 | 3 | 1.94% | 1.93% |
| 47,926 | 12 | 1.76% | 1.91% |

Measured tracks `(1 - e^(-kn/m))^k` within sampling noise (the small constant excess is expected: the formula assumes independent hashes). Doubling `m` cuts the rate ~40x; too few hashes (3) under-use the array, too many (12) fill it with 1s; k = 7 is the minimum. At optimal k about half the bits end up set.

## Verification
No false negatives over 10,000 items; empty filter contains nothing; bit helpers don't disturb neighbours; k in-range deterministic positions; measured rate within tolerance of theory for four (m, k) settings; "more bits lowers it, k=1 or k=20 raises it"; estimated count within 5%; counting-filter removal leaves other items intact, duplicate adds need matching removes, counters saturate; invalid parameters raise.

## Interview notes
- Why no false negatives: bits only go 0 -> 1 on add.
- Choose k = (m/n) ln 2; false positives rise as n exceeds the capacity you sized for (a filter does not grow; scalable Bloom filters chain new ones).
- Deletion needs counters (above); a cuckoo filter is the usual alternative.
- Real uses: LSM stores (Cassandra, HBase) skip SSTables that can't contain a key; CDNs admit an object to cache only on its second request; safe-browsing style prefilters before a network lookup.

## Limits
Not thread-safe; no serialization; MD5 and SHA-256 are used for speed and spread, not security: a hostile user who can choose usernames could craft collisions, so don't use it as the only gate where that matters (a "taken" answer should be re-checked against the database).
