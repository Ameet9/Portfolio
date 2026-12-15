# SplitEasy: Splitwise-style expense splitter CLI

Log shared expenses, see who is owed, and get a short list of payments that settles the group.

```bash
pip install -r requirements.txt
pytest
python cli.py add-expense -g goa --paid-by Ameet --amount 1200 --among Ameet,Rohan,Sam,Priya -d dinner
python cli.py add-expense -g goa --paid-by Rohan --amount 450.50 --among Ameet,Rohan
python cli.py balances -g goa
python cli.py settle   -g goa      # e.g. "Sam owes Ameet ₹300.00"
python cli.py delete-expense -g goa 2
```
`--db FILE` or `SPLITEASY_DB` picks the SQLite file (default `./spliteasy.db`). Groups and members are created on first mention.

## Design
- **Money is integer paise.** Amounts parse via `Decimal`; more than 2 decimals, zero, negative, NaN are rejected. Equal splits give the remainder paise one each to the first people in sorted-name order, so shares always sum exactly (100.00 / 3 = 33.33, 33.33, 33.34) and balances always sum to 0.
- **Expenses are stored, balances are recomputed.** Gives an audit trail and makes delete/undo trivial. Schema: `groups`, `members`, `expenses`, `expense_splits` (FKs, `CHECK amount > 0`); writes are one transaction; all SQL is parameterized (an injection test is included).
- **Settlement** (`settle.py`): net balances first (A owes B 200 and B owes A 150 collapses to one 50 payment), then two heaps, creditors and debtors, repeatedly pairing the largest of each. Each step zeroes at least one person, so at most n-1 payments, O(n log n) versus O(n² log n) for re-sorting every round (heapq is a min-heap, so values are negated).
- Greedy is **not guaranteed minimal**: the true minimum-transactions problem is NP-hard (it relates to partitioning balances into zero-sum subsets). Example: balances +5,+5,-5,-5 settle in 2 payments, but greedy on some inputs can use more than the optimum. Not implemented: exact subset-partition search for small groups.

## Limits
Equal splits only (no percentages/exact amounts), single currency, no auth or multi-user concurrency control beyond SQLite's own locking.
