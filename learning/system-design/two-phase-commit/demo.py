from twopc import Coordinator, CoordinatorCrash, Participant


def banner(title: str) -> None:
    print(f"\n=== {title} ===")


banner("1. Happy path")
Coordinator().run_transaction([Participant("orders"), Participant("payments")])

banner("2. A participant votes NO")
Coordinator().run_transaction([Participant("orders"), Participant("payments", will_fail_on_prepare=True)])

banner("3. Participant crashes during commit (blocking)")
ps = [Participant("orders"), Participant("payments", will_crash_on_commit=True)]
Coordinator().run_transaction(ps)
for p in ps:
    print(f"  {p.name}: {p.state.value}, blocked={p.is_blocked}")

banner("4. Coordinator crashes after prepare")
c = Coordinator()
ps = [Participant("orders"), Participant("payments")]
try:
    c.run_transaction(ps, crash_before_decision=True)
except CoordinatorCrash:
    for p in ps:
        print(f"  {p.name}: {p.state.value}, blocked={p.is_blocked}  <- cannot decide alone")
c.recover("tx-1", ps)
for p in ps:
    print(f"  {p.name}: {p.state.value}")
