"""Net balances and greedy debt settlement with two heaps."""
from __future__ import annotations

import heapq
from typing import Iterable

from money import split_evenly

Expense = tuple[str, int, list[str]]  # (paid_by, amount_paise, split_among)


def net_balances(expenses: Iterable[Expense]) -> dict[str, int]:
    """+ = is owed money, - = owes money. Always sums to zero."""
    bal: dict[str, int] = {}
    for paid_by, amount, among in expenses:
        bal[paid_by] = bal.get(paid_by, 0) + amount
        for person, share in split_evenly(amount, among).items():
            bal[person] = bal.get(person, 0) - share
    return bal


def settle(balances: dict[str, int]) -> list[tuple[str, str, int]]:
    """Return (debtor, creditor, paise) payments. Each step fully clears at least one
    person, so at most n-1 payments. Greedy: near-minimal, not provably minimal
    (true minimum is NP-hard). O(n log n) via heaps."""
    if sum(balances.values()) != 0:
        raise ValueError("balances do not sum to zero")
    # heapq is a min-heap: negate amounts so the largest comes out first; name breaks ties.
    creditors = [(-v, n) for n, v in balances.items() if v > 0]
    debtors = [(v, n) for n, v in balances.items() if v < 0]  # v negative: most negative first
    heapq.heapify(creditors)
    heapq.heapify(debtors)
    payments = []
    while creditors and debtors:
        neg_credit, creditor = heapq.heappop(creditors)
        neg_debt, debtor = heapq.heappop(debtors)
        credit, debt = -neg_credit, -neg_debt
        pay = min(credit, debt)
        payments.append((debtor, creditor, pay))
        if credit > pay:
            heapq.heappush(creditors, (-(credit - pay), creditor))
        if debt > pay:
            heapq.heappush(debtors, (-(debt - pay), debtor))
    return payments
