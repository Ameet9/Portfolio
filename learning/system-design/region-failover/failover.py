"""Active-passive multi-region failover with fencing tokens.

Everything runs on a virtual clock so tests are deterministic. Nothing here
talks to a network: a "region" is an object, a "partition" is a flag.

Pieces
------
FencedStore   the shared resource (think: object storage / a database). It
              remembers the highest fencing token it has seen and refuses any
              write that carries a lower one. This is what actually prevents
              split brain; the orchestrator alone cannot.
Region        a replica that holds data and applies replicated writes.
Orchestrator  health-checks the primary, promotes a standby after N
              consecutive failed checks, and hands the new primary a higher
              fencing token.
"""
from __future__ import annotations

from dataclasses import dataclass, field


class StaleToken(Exception):
    """A write carried a fencing token older than one the store has seen."""


class FencedStore:
    """Rejects writes whose token is lower than the highest token seen.

    `enforce=False` turns the check off so the demo and tests can show what
    happens WITHOUT fencing.
    """

    def __init__(self, enforce: bool = True) -> None:
        self.enforce = enforce
        self.highest_token = 0
        self.data: dict[str, tuple[str, int]] = {}  # key -> (value, writer token)
        self.rejected: list[tuple[str, int]] = []   # (writer, token)

    def write(self, key: str, value: str, token: int, writer: str) -> None:
        if self.enforce and token < self.highest_token:
            self.rejected.append((writer, token))
            raise StaleToken(f"{writer} token {token} < {self.highest_token}")
        self.highest_token = max(self.highest_token, token)
        self.data[key] = (value, token)


@dataclass
class Region:
    name: str
    alive: bool = True            # the process is running
    reachable: bool = True        # the orchestrator can reach it (partition flag)
    token: int = 0                # the fencing token this region believes it holds
    believes_primary: bool = False   # what the region itself thinks; only updated if a message reaches it
    applied_seq: int = 0          # replication position
    log: list[tuple[int, str, str]] = field(default_factory=list)

    def healthy_to_orchestrator(self) -> bool:
        return self.alive and self.reachable

    def apply(self, seq: int, key: str, value: str) -> None:
        self.log.append((seq, key, value))
        self.applied_seq = seq


class Orchestrator:
    """Promotes a standby after `threshold` consecutive failed health checks.

    Why a threshold: one dropped probe must not trigger a failover (flapping
    is worse than a few seconds of delay). Why a monotonic token: promotion
    is the only place a new token is minted, so tokens give a total order on
    "who was primary when".
    """

    def __init__(self, regions: list[Region], store: FencedStore, threshold: int = 3) -> None:
        if threshold < 1:
            raise ValueError("threshold must be >= 1")
        if len(regions) < 2:
            raise ValueError("need at least two regions")
        self.regions = {r.name: r for r in regions}
        self.store = store
        self.threshold = threshold
        self.misses: dict[str, int] = {r.name: 0 for r in regions}
        self.epoch = 0
        self.events: list[str] = []
        self.primary: str = regions[0].name
        self._set_primary(self.primary)

    # -- promotion -------------------------------------------------------
    def _set_primary(self, name: str) -> None:
        self.epoch += 1
        for r in self.regions.values():
            # The demote message only arrives if the region is reachable. A
            # partitioned old primary keeps believing it is primary: that is
            # the split-brain hazard fencing exists for.
            if r.name != name and r.healthy_to_orchestrator():
                r.believes_primary = False
        new = self.regions[name]
        new.believes_primary = True
        new.token = self.epoch
        self.primary = name
        self.events.append(f"epoch {self.epoch}: {name} is primary")

    def _best_standby(self) -> Region | None:
        """Healthy standby with the most data (smallest replication lag)."""
        cands = [r for n, r in self.regions.items()
                 if n != self.primary and r.healthy_to_orchestrator()]
        return max(cands, key=lambda r: r.applied_seq, default=None)

    # -- health loop -----------------------------------------------------
    def tick(self) -> None:
        """One health-check round (call once per probe interval)."""
        prim = self.regions[self.primary]
        if prim.healthy_to_orchestrator():
            self.misses[self.primary] = 0
            return
        self.misses[self.primary] += 1
        if self.misses[self.primary] < self.threshold:
            return
        standby = self._best_standby()
        if standby is None:
            self.events.append(f"{self.primary} down but no healthy standby; staying put")
            return
        old = self.primary
        self._set_primary(standby.name)
        self.misses[old] = 0
        self.events.append(f"failover {old} -> {standby.name}")

    # -- data path -------------------------------------------------------
    def replicate(self, seq: int, key: str, value: str, to: list[str]) -> None:
        for n in to:
            self.regions[n].apply(seq, key, value)


def client_write(region: Region, store: FencedStore, key: str, value: str) -> bool:
    """A region that *thinks* it is primary writes to the shared store using
    the token it was last given. Returns True if the store accepted it."""
    if not (region.alive and region.believes_primary):
        return False
    try:
        store.write(key, value, region.token, region.name)
        return True
    except StaleToken:
        return False
