# Delivery Capacity Planner (Binary Search on the Answer)

```bash
python capacity.py --weights 1 2 3 4 5 6 7 8 9 10 --days 5   # prints lo/hi/mid trace
python benchmark.py
python -m pytest -q
```

Binary search runs over *possible capacities*, not the input array. It works because `can_ship(capacity)` is monotonic: once a capacity is enough, every larger one is too.

- `lo = max(weights)` (must fit the heaviest package), `hi = sum(weights)` (everything in one day).
- `can_ship` -> `hi = mid` (mid might be the answer); else `lo = mid + 1`. Using `mid - 1` could discard the answer.
- Complexity `O(n log(sum))`; brute force is `O(n * range)`. Brute force is kept as an oracle and cross-checked on 300 random inputs.

Same pattern: Koko eating bananas, split array largest sum, bouquets in M days.
