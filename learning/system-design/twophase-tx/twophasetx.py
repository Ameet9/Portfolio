"""TwoPhaseTx: a Two-Phase Commit coordinator with bank-account participants.

Durability model (what survives a crash):  `balance` and `log` are durable (they are on disk);
`locks` and anything else in memory are lost. Every promise is logged BEFORE it is made:
  participant: log PREPARED  -> then vote YES
  coordinator: log decision  -> then tell anyone (the "commit point")
Messages are method calls. A down node raises `Unreachable`, which stands in for a timeout.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

COMMIT, ABORT = "COMMIT", "ABORT"


class Unreachable(Exception):
    """The node is down or the call timed out."""


class CoordinatorCrash(Exception):
    """Injected: the coordinator process dies at a chosen point."""


@dataclass
class Participant:
    name: str
    balance: int
    log: list[tuple[str, str, int]] = field(default_factory=list)     # durable: (event, tx, delta)
    locks: dict[str, int] = field(default_factory=dict)               # volatile: tx -> reserved delta
    up: bool = True

    # ---- protocol ---------------------------------------------------------------------------
    def prepare(self, tx: str, delta: int) -> bool:
        """Phase 1. Vote YES only if the change is possible AND we can hold it until told the outcome."""
        self._need_up()
        if tx in self.locks:                                # duplicate PREPARE: same answer
            return True
        if not isinstance(delta, int) or isinstance(delta, bool):
            return False
        if self.locks:                                      # one in-flight tx per account (the lock)
            return False
        if self.balance + delta < 0:                        # insufficient funds
            return False
        self.log.append(("PREPARED", tx, delta))            # durable BEFORE the YES leaves this node
        self.locks[tx] = delta
        return True

    def commit(self, tx: str) -> None:
        self._need_up()
        if tx in self.locks:                                # idempotent: a repeated COMMIT is a no-op
            self.balance += self.locks.pop(tx)
            self.log.append(("COMMITTED", tx, 0))

    def abort(self, tx: str) -> None:
        self._need_up()
        if tx in self.locks:
            self.locks.pop(tx)
            self.log.append(("ABORTED", tx, 0))

    # ---- failure and recovery ---------------------------------------------------------------
    def crash(self) -> None:
        self.up = False
        self.locks.clear()                                  # memory is gone

    def restart(self, coordinator: "Coordinator") -> list[str]:
        """Rebuild from the log. Returns tx ids still IN DOUBT (prepared, outcome unknown)."""
        self.up = True
        done = {tx for ev, tx, _ in self.log if ev in ("COMMITTED", "ABORTED")}
        for ev, tx, delta in self.log:
            if ev == "PREPARED" and tx not in done:
                self.locks[tx] = delta                      # we promised: re-take the reservation
        in_doubt = []
        for tx in list(self.locks):
            try:
                outcome = coordinator.decision(tx)          # "what did you decide for tx?"
            except Unreachable:
                outcome = None
            if outcome == COMMIT:
                self.commit(tx)
            elif outcome == ABORT:
                self.abort(tx)
            else:
                in_doubt.append(tx)                         # BLOCKED: we may neither commit nor abort alone
        return in_doubt

    def _need_up(self) -> None:
        if not self.up:
            raise Unreachable(self.name)


@dataclass
class Coordinator:
    participants: dict[str, Participant]
    log: list[tuple[str, str]] = field(default_factory=list)          # durable: (BEGIN|COMMIT|ABORT, tx)
    pending: dict[str, set[str]] = field(default_factory=dict)        # volatile: tx -> participants not yet told
    up: bool = True

    def decision(self, tx: str) -> Optional[str]:
        """Answer a participant's recovery question. Presumed abort: no logged decision means we never decided
        COMMIT, and we will never decide it now, so ABORT is safe."""
        if not self.up:
            raise Unreachable("coordinator")
        for ev, t in self.log:
            if t == tx and ev in (COMMIT, ABORT):
                return ev
        if any(ev == "BEGIN" and t == tx for ev, t in self.log) and tx in self.pending:
            return None                                     # still running: not decided yet
        return ABORT

    def run(self, tx: str, deltas: dict[str, int], *, crash_after_votes: bool = False,
            crash_after_decision: bool = False) -> str:
        """Run one transaction. `deltas` maps participant name -> signed change. Returns COMMIT or ABORT."""
        if not self.up:
            raise Unreachable("coordinator")
        unknown = set(deltas) - set(self.participants)
        if unknown:
            raise ValueError(f"unknown participants: {sorted(unknown)}")
        if any(t == tx for _, t in self.log):
            raise ValueError(f"transaction id {tx!r} already used")
        self.log.append(("BEGIN", tx))
        self.pending[tx] = set(deltas)

        votes_yes = True                                    # ---- phase 1: PREPARE / vote
        for name, delta in deltas.items():
            try:
                if not self.participants[name].prepare(tx, delta):
                    votes_yes = False
            except Unreachable:                             # no answer within the timeout counts as NO
                votes_yes = False
            if not votes_yes:
                break
        if crash_after_votes:                               # died before logging a decision -> presumed abort
            self.up = False
            self.pending.pop(tx, None)
            raise CoordinatorCrash("after votes, before decision")

        decision = COMMIT if votes_yes else ABORT           # ---- the commit point: log, THEN tell
        self.log.append((decision, tx))
        if crash_after_decision:
            self.up = False
            self.pending.pop(tx, None)
            raise CoordinatorCrash("after logging decision, before telling anyone")
        self._deliver(tx, decision)
        return decision

    def _deliver(self, tx: str, decision: str) -> None:     # ---- phase 2
        for name in list(self.pending.get(tx, ())):
            try:
                p = self.participants[name]
                p.commit(tx) if decision == COMMIT else p.abort(tx)
                self.pending[tx].discard(name)
            except Unreachable:
                pass                                        # keep it pending; retried by retry_pending()
        if not self.pending.get(tx):
            self.pending.pop(tx, None)

    def retry_pending(self) -> None:
        for tx in list(self.pending):
            d = self.decision(tx)
            if d:
                self._deliver(tx, d)

    def crash(self) -> None:
        self.up = False
        self.pending.clear()

    def restart(self) -> None:
        """Rebuild pending work from the log: any decided tx may still need telling (idempotent)."""
        self.up = True
        decided = {t: ev for ev, t in self.log if ev in (COMMIT, ABORT)}
        for tx, ev in decided.items():
            self.pending[tx] = set(self.participants)       # re-send to all; participants ignore repeats
            self._deliver(tx, ev)


def transfer(coord: Coordinator, tx: str, src: str, dst: str, amount: int, fee_to: str | None = None, fee: int = 0) -> str:
    """Move money between accounts, optionally skimming a fee to a third participant, atomically."""
    if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
        raise ValueError("amount must be a positive int")
    if src == dst:
        raise ValueError("source and destination must differ")
    deltas = {src: -(amount + fee), dst: amount}
    if fee_to:
        deltas[fee_to] = fee
    return coord.run(tx, deltas)
