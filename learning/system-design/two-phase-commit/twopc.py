"""Simulated Two-Phase Commit (2PC) coordinator with failure scenarios.

Run `python demo.py` to watch the protocol unfold, `pytest` to verify it.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Callable


class State(str, Enum):
    INIT = "INIT"
    PREPARED = "PREPARED"  # voted yes, holding locks, waiting for the decision
    COMMITTED = "COMMITTED"
    ABORTED = "ABORTED"


class Decision(str, Enum):
    COMMIT = "COMMIT"
    ABORT = "ABORT"


class ParticipantCrash(Exception):
    """Raised when a participant fails mid-protocol."""


class CoordinatorCrash(Exception):
    """Raised to simulate the coordinator dying mid-protocol."""


@dataclass
class Participant:
    name: str
    will_fail_on_prepare: bool = False
    will_crash_on_commit: bool = False
    state: State = State.INIT
    holding_lock: bool = False

    def prepare(self) -> bool:
        """Phase 1: vote. A yes vote is a promise to commit if told to."""
        if self.will_fail_on_prepare:
            self.state = State.ABORTED
            return False
        self.state = State.PREPARED
        self.holding_lock = True
        return True

    def commit(self) -> None:
        if self.will_crash_on_commit:
            # Stays PREPARED with its lock held: the 2PC blocking problem.
            raise ParticipantCrash(f"{self.name} crashed during commit")
        self.state = State.COMMITTED
        self.holding_lock = False

    def abort(self) -> None:
        self.state = State.ABORTED
        self.holding_lock = False

    @property
    def is_blocked(self) -> bool:
        return self.state is State.PREPARED and self.holding_lock


@dataclass
class TransactionLog:
    """Write-ahead log of coordinator decisions, enabling crash recovery."""

    path: Path | None = None
    entries: list[dict] = field(default_factory=list)

    def append(self, tx_id: str, event: str) -> None:
        entry = {"tx": tx_id, "event": event}
        self.entries.append(entry)
        if self.path:
            with self.path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(entry) + "\n")

    def last_event(self, tx_id: str) -> str | None:
        for entry in reversed(self.entries):
            if entry["tx"] == tx_id:
                return entry["event"]
        return None


class Coordinator:
    def __init__(
        self,
        log: TransactionLog | None = None,
        out: Callable[[str], None] = print,
    ) -> None:
        self.log = log or TransactionLog()
        self._out = out

    def _say(self, msg: str) -> None:
        self._out(msg)

    def run_transaction(
        self,
        participants: list[Participant],
        tx_id: str = "tx-1",
        crash_before_decision: bool = False,
    ) -> Decision:
        self.log.append(tx_id, "BEGIN")

        # Phase 1: prepare / vote. Stop at the first "no": the outcome is already abort.
        self._say(f"[{tx_id}] PHASE 1: PREPARE")
        votes_yes = True
        for p in participants:
            self._say(f"  coordinator -> {p.name}: PREPARE")
            vote = p.prepare()
            self._say(f"  {p.name} -> coordinator: {'YES' if vote else 'NO'}")
            if not vote:
                votes_yes = False
                break

        if crash_before_decision:
            # Votes collected, decision NOT logged or sent.
            self._say(f"[{tx_id}] !! coordinator crashed before deciding")
            raise CoordinatorCrash(tx_id)

        decision = Decision.COMMIT if votes_yes else Decision.ABORT
        # The decision is durable BEFORE anyone is told. That ordering is the point.
        self.log.append(tx_id, decision.value)

        # Phase 2: commit / abort
        self._say(f"[{tx_id}] PHASE 2: {decision.value}")
        for p in participants:
            self._say(f"  coordinator -> {p.name}: {decision.value}")
            try:
                p.commit() if decision is Decision.COMMIT else p.abort()
            except ParticipantCrash as exc:
                self._say(f"  !! {exc}; state={p.state.value}, lock held={p.holding_lock}")
        return decision

    def recover(self, tx_id: str, participants: list[Participant]) -> Decision:
        """Resume after a coordinator restart using the log.

        No decision logged -> presumed abort (safe: nobody can have committed).
        Decision logged -> re-send it (participants must handle duplicates).
        """
        last = self.log.last_event(tx_id)
        decision = Decision.COMMIT if last == Decision.COMMIT.value else Decision.ABORT
        self._say(f"[{tx_id}] RECOVERY: log says {last!r} -> {decision.value}")
        for p in participants:
            if p.state is State.COMMITTED or p.state is State.ABORTED:
                continue
            try:
                p.commit() if decision is Decision.COMMIT else p.abort()
            except ParticipantCrash as exc:
                self._say(f"  !! {exc}")
        return decision


# 2PC vs Saga
# - 2PC blocks: prepared participants hold locks until the coordinator decides; Saga never holds cross-service locks.
# - Saga steps commit locally and undo via compensating actions; 2PC aborts via rollback of uncommitted work.
# - 2PC gives atomic, isolated outcomes (consistency); Saga is eventually consistent, with visible intermediate states.
# - Under failure 2PC sacrifices availability (CAP: CP); Saga favors availability (AP-leaning).
# - Use 2PC for short, strict transactions among few systems; Saga for long-lived microservice workflows.
