"""RaftLite: leader election + log replication on a deterministic simulated network (no real sockets, no clock).

Implements the core of Raft (Ongaro & Ousterhout): terms, randomised election timeouts, RequestVote with the
log up-to-date check, AppendEntries with consistency check and conflict truncation, commit by majority of the
CURRENT term only, and apply to a state machine. NOT implemented: persistence, membership change, snapshots,
client-request dedup, read leases. All nodes are in one process and time is an integer 'ms' you advance.
"""
from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Any

FOLLOWER, CANDIDATE, LEADER = "follower", "candidate", "leader"


@dataclass
class Msg:
    src: int
    dst: int
    kind: str          # vote_req | vote_resp | append_req | append_resp
    term: int
    body: dict = field(default_factory=dict)
    deliver_at: int = 0


class Network:
    """Seeded, so every run is reproducible. Supports latency, drops, node crashes and partitions."""

    def __init__(self, rng: random.Random, latency=(1, 5), drop=0.0):
        self.rng, self.latency, self.drop = rng, latency, drop
        self.inflight: list[Msg] = []
        self.down: set[int] = set()
        self.blocked: set[frozenset[int]] = set()      # unordered pairs that cannot talk

    def partition(self, group_a: set[int], group_b: set[int]) -> None:
        for a in group_a:
            for b in group_b:
                self.blocked.add(frozenset((a, b)))

    def heal(self) -> None:
        self.blocked.clear()

    def send(self, msg: Msg, now: int) -> None:
        if msg.src in self.down or msg.dst in self.down or frozenset((msg.src, msg.dst)) in self.blocked:
            return
        if self.rng.random() < self.drop:
            return
        msg.deliver_at = now + self.rng.randint(*self.latency)
        self.inflight.append(msg)

    def due(self, now: int) -> list[Msg]:
        ready = [m for m in self.inflight if m.deliver_at <= now]
        self.inflight = [m for m in self.inflight if m.deliver_at > now]
        self.rng.shuffle(ready)                          # arbitrary arrival order within a tick
        return [m for m in ready if m.dst not in self.down and
                frozenset((m.src, m.dst)) not in self.blocked]


class Node:
    HEARTBEAT = 25
    ELECTION = (150, 300)

    def __init__(self, nid: int, peers: list[int], net: Network, rng: random.Random):
        self.id, self.peers, self.net, self.rng = nid, peers, net, rng
        self.state = FOLLOWER
        self.term = 0
        self.voted_for: int | None = None
        self.log: list[tuple[int, Any]] = []             # (term, command); index 1-based externally
        self.commit_index = 0
        self.last_applied = 0
        self.applied: list[Any] = []                     # the state machine: ordered applied commands
        self.votes: set[int] = set()
        self.next_index: dict[int, int] = {}
        self.match_index: dict[int, int] = {}
        self.leader_id: int | None = None
        self.election_deadline = 0
        self.next_heartbeat = 0
        self.reset_election_timer(0)

    # ── helpers ──────────────────────────────────────────────────────────────
    @property
    def majority(self) -> int:
        return (len(self.peers) + 1) // 2 + 1

    def last_index(self) -> int:
        return len(self.log)

    def last_term(self) -> int:
        return self.log[-1][0] if self.log else 0

    def term_at(self, index: int) -> int:
        return self.log[index - 1][0] if index >= 1 else 0

    def reset_election_timer(self, now: int) -> None:
        self.election_deadline = now + self.rng.randint(*self.ELECTION)

    def send(self, dst: int, kind: str, now: int, **body) -> None:
        self.net.send(Msg(self.id, dst, kind, self.term, body), now)

    def become_follower(self, term: int, now: int) -> None:
        if term > self.term:
            self.term, self.voted_for = term, None
        self.state = FOLLOWER
        self.votes.clear()
        self.reset_election_timer(now)

    # ── time ─────────────────────────────────────────────────────────────────
    def tick(self, now: int) -> None:
        if self.state == LEADER:
            if now >= self.next_heartbeat:
                self.broadcast_append(now)
        elif now >= self.election_deadline:
            self.start_election(now)

    def start_election(self, now: int) -> None:
        self.state, self.term = CANDIDATE, self.term + 1
        self.voted_for, self.votes = self.id, {self.id}
        self.leader_id = None
        self.reset_election_timer(now)
        if len(self.votes) >= self.majority:             # single-node cluster
            self.become_leader(now)
            return
        for p in self.peers:
            self.send(p, "vote_req", now, last_index=self.last_index(), last_term=self.last_term())

    def become_leader(self, now: int) -> None:
        self.state, self.leader_id = LEADER, self.id
        self.next_index = {p: self.last_index() + 1 for p in self.peers}
        self.match_index = {p: 0 for p in self.peers}
        self.broadcast_append(now)

    def broadcast_append(self, now: int) -> None:
        self.next_heartbeat = now + self.HEARTBEAT
        for p in self.peers:
            ni = self.next_index[p]
            prev = ni - 1
            self.send(p, "append_req", now, prev_index=prev, prev_term=self.term_at(prev),
                      entries=list(self.log[prev:]), leader_commit=self.commit_index)

    # ── client ───────────────────────────────────────────────────────────────
    def propose(self, command: Any, now: int) -> int | None:
        if self.state != LEADER:
            return None
        self.log.append((self.term, command))
        if not self.peers:
            self.advance_commit()
        else:
            self.broadcast_append(now)
        return self.last_index()

    # ── message handling ─────────────────────────────────────────────────────
    def on_message(self, m: Msg, now: int) -> None:
        if m.term > self.term:
            self.become_follower(m.term, now)            # any newer term: step down immediately
        handler = {"vote_req": self.on_vote_req, "vote_resp": self.on_vote_resp,
                   "append_req": self.on_append_req, "append_resp": self.on_append_resp}[m.kind]
        handler(m, now)

    def on_vote_req(self, m: Msg, now: int) -> None:
        granted = False
        if m.term == self.term and self.voted_for in (None, m.src):
            # only vote for a candidate whose log is at least as up to date as ours
            up_to_date = (m.body["last_term"], m.body["last_index"]) >= (self.last_term(), self.last_index())
            if up_to_date:
                granted, self.voted_for = True, m.src
                self.reset_election_timer(now)
        self.send(m.src, "vote_resp", now, granted=granted)

    def on_vote_resp(self, m: Msg, now: int) -> None:
        if self.state != CANDIDATE or m.term != self.term or not m.body["granted"]:
            return
        self.votes.add(m.src)
        if len(self.votes) >= self.majority:
            self.become_leader(now)

    def on_append_req(self, m: Msg, now: int) -> None:
        b = m.body
        if m.term < self.term:
            self.send(m.src, "append_resp", now, success=False, match=0)
            return
        # a valid leader for this term exists
        self.state, self.leader_id = FOLLOWER, m.src
        self.reset_election_timer(now)
        if b["prev_index"] > self.last_index() or self.term_at(b["prev_index"]) != b["prev_term"]:
            self.send(m.src, "append_resp", now, success=False, match=0)     # consistency check failed
            return
        idx = b["prev_index"]
        for entry in b["entries"]:
            idx += 1
            if idx <= self.last_index():
                if self.log[idx - 1][0] != entry[0]:
                    del self.log[idx - 1:]               # conflict: drop it and everything after
                    self.log.append(entry)
            else:
                self.log.append(entry)
        match = b["prev_index"] + len(b["entries"])
        if b["leader_commit"] > self.commit_index:
            self.commit_index = min(b["leader_commit"], match)
            self.apply_committed()
        self.send(m.src, "append_resp", now, success=True, match=match)

    def on_append_resp(self, m: Msg, now: int) -> None:
        if self.state != LEADER or m.term != self.term:
            return
        p = m.src
        if m.body["success"]:
            self.match_index[p] = max(self.match_index[p], m.body["match"])
            self.next_index[p] = self.match_index[p] + 1
            self.advance_commit()
        else:
            self.next_index[p] = max(1, self.next_index[p] - 1)   # back up and retry

    def advance_commit(self) -> None:
        for n in range(self.last_index(), self.commit_index, -1):
            replicated = 1 + sum(1 for p in self.peers if self.match_index.get(p, 0) >= n)
            # Raft §5.4.2: only count replicas for entries of the CURRENT term
            if replicated >= self.majority and self.term_at(n) == self.term:
                self.commit_index = n
                self.apply_committed()
                break

    def apply_committed(self) -> None:
        while self.last_applied < self.commit_index:
            self.last_applied += 1
            self.applied.append(self.log[self.last_applied - 1][1])


class Cluster:
    def __init__(self, n: int = 5, seed: int = 1, latency=(1, 5), drop: float = 0.0):
        self.rng = random.Random(seed)
        self.net = Network(self.rng, latency, drop)
        ids = list(range(n))
        self.nodes = {i: Node(i, [j for j in ids if j != i], self.net, random.Random(seed * 1000 + i)) for i in ids}
        self.now = 0
        self.leaders_by_term: dict[int, set[int]] = {}   # safety witness: must never hold 2 ids for one term

    def step(self, ms: int = 1) -> None:
        for _ in range(ms):
            self.now += 1
            for m in self.net.due(self.now):
                self.nodes[m.dst].on_message(m, self.now)
            for i, node in self.nodes.items():
                if i not in self.net.down:
                    node.tick(self.now)
                    if node.state == LEADER:
                        self.leaders_by_term.setdefault(node.term, set()).add(i)

    def run_until(self, cond, limit: int = 5000) -> bool:
        for _ in range(limit):
            if cond():
                return True
            self.step()
        return cond()

    def leader(self) -> Node | None:
        """The live leader with the highest term."""
        ls = [n for i, n in self.nodes.items() if n.state == LEADER and i not in self.net.down]
        return max(ls, key=lambda n: n.term) if ls else None

    def crash(self, i: int) -> None:
        self.net.down.add(i)

    def restart(self, i: int) -> None:
        """Crash-recover with persistent state (term, vote, log) kept; volatile state reset."""
        self.net.down.discard(i)
        n = self.nodes[i]
        n.state, n.leader_id = FOLLOWER, None
        n.votes.clear()
        n.reset_election_timer(self.now)

    def submit(self, command: Any) -> int | None:
        ld = self.leader()
        return ld.propose(command, self.now) if ld else None

    def committed_everywhere(self, upto: int, among: list[int] | None = None) -> bool:
        ids = among if among is not None else [i for i in self.nodes if i not in self.net.down]
        return all(self.nodes[i].commit_index >= upto for i in ids)
