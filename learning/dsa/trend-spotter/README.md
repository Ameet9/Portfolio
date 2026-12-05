# TrendSpotter: Boyer-Moore Majority Vote (n/2 and n/3)

```bash
python trendspotter.py --generate 200000           # >n/3 trending tags on a synthetic stream
python trendspotter.py mentions.txt --mode half    # >n/2 majority
pytest
```

## How it works
Keep k-1 candidate/count pairs. A match increments, a free slot adopts the element, and a mismatch decrements every candidate (k distinct elements cancel together). Anything over n/k occurrences cannot be fully cancelled, so it survives.

## Things worth being able to say
- **Pass 1 yields candidates, not proof.** On `[1,2,3,1,2,3]` it still returns a candidate; the verification pass (pass 2) rejects it.
- **At most k-1 winners** (pigeonhole): three elements each above n/3 would exceed n in total.
- **Win is space, not time.** Both this and a hashmap are O(n) time; this is O(k) space and works on streams, though verification needs a second pass over stored data (or an approximate answer if you can't re-read).
- "More than" is strict: exactly n/2 or n/3 occurrences does not qualify (tested).
- Tests cross-check against a hashmap oracle on 50 random seeds for k = 2, 3, 4.
- Pure-Python caveat: the hashmap baseline (`Counter`) runs in C, so Boyer-Moore is *slower* wall-clock here (~64 ms vs ~14 ms on 200k mentions). The benefit is O(1) space and streaming, not speed.
