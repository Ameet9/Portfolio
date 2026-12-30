from raftlite import Cluster

c = Cluster(5, seed=7)
c.run_until(lambda: c.leader() is not None)
L = c.leader()
print(f"t={c.now:>5}ms  leader elected: node {L.id}, term {L.term}")
for cmd in ("set x=1", "set y=2", "set x=3"):
    c.submit(cmd)
c.run_until(lambda: c.committed_everywhere(3))
print(f"t={c.now:>5}ms  3 commands committed on all nodes; applied on leader: {L.applied}")

print(f"t={c.now:>5}ms  >>> killing leader {L.id}")
c.crash(L.id)
t0 = c.now
c.run_until(lambda: c.leader() is not None and c.leader().id != L.id)
L2 = c.leader()
print(f"t={c.now:>5}ms  new leader: node {L2.id}, term {L2.term}  (failover took {c.now - t0} ms)")
c.submit("set z=9")
c.run_until(lambda: c.committed_everywhere(4))
print(f"t={c.now:>5}ms  new command committed by remaining 4 nodes")

c.restart(L.id)
c.run_until(lambda: c.nodes[L.id].commit_index >= 4)
print(f"t={c.now:>5}ms  old leader {L.id} rejoined as {c.nodes[L.id].state}; its applied log: {c.nodes[L.id].applied}")
assert all(len(v) == 1 for v in c.leaders_by_term.values()), "two leaders in one term!"
print("safety: at most one leader per term in every term observed:", {t: sorted(v) for t, v in c.leaders_by_term.items()})
