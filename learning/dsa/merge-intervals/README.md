# Calendar Conflict Resolver (Merge Intervals)

Merge overlapping meetings, list conflicts, check attendability and compute minimum rooms.

```bash
python intervals.py                              # sample day
python intervals.py 09:00-10:00 09:30-10:30      # your own meetings
python -m pytest -q                              # 11 tests
```

| Function | Idea | Complexity |
|---|---|---|
| `merge_intervals` | Sort by start, compare only with last merged | O(n log n) |
| `can_attend_all` | Sorted adjacent pairs must not overlap | O(n log n) |
| `find_conflicts` | Sorted sweep, break once next start >= end | O(n log n + k) |
| `min_meeting_rooms` | Min-heap of end times; peak size = rooms | O(n log n) |
| `min_meeting_rooms_two_pointers` | Sorted starts vs sorted ends | O(n log n), O(1) extra after sorts |

## Decisions

- Half-open `[start, end)`: `a.start < b.end and b.start < a.end`. Touching meetings are not conflicts (`<=` would flag them; ask the interviewer).
- Heap pops `end <= start` so a room freed at 10:00 is reusable by a 10:00 meeting.
- Invalid intervals (`start >= end`) raise instead of silently corrupting results.
- Heap and two-pointer versions are cross-checked on 200 random inputs.

## Interview notes

- Sorting is what makes a single linear sweep possible.
- Streaming intervals: keep a sorted structure (balanced BST / interval tree) for online insert and merge.
