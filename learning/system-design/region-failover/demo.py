"""Replay the same partition twice: once without fencing, once with."""
from failover import FencedStore, Orchestrator, Region, client_write


def scenario(enforce: bool) -> None:
    a, b, c = Region("us-east"), Region("eu-west"), Region("ap-south")
    store = FencedStore(enforce=enforce)
    orch = Orchestrator([a, b, c], store, threshold=3)

    client_write(a, store, "balance", "100")
    print(f"  t0  us-east writes balance=100            -> store {store.data['balance']}")

    a.reachable = False  # network partition: us-east is alive but unreachable
    for i in range(3):
        orch.tick()
    new = orch.regions[orch.primary]
    print(f"  t1  3 failed probes, orchestrator promotes {new.name} (token {new.token})")

    client_write(new, store, "balance", "250")
    print(f"  t2  {new.name} writes balance=250              -> store {store.data['balance']}")

    ok = client_write(a, store, "balance", "100")
    print(f"  t3  zombie us-east (token {a.token}) writes 100  -> accepted={ok}, store {store.data['balance']}")
    print(f"      final balance = {store.data['balance'][0]}  ({'CORRECT' if store.data['balance'][0] == '250' else 'WRONG: newer write lost'})")


print("WITHOUT fencing"); scenario(False)
print("\nWITH fencing");    scenario(True)
