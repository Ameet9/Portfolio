"""python demo.py : the four stories of 2PC on bank accounts."""
from twophasetx import Coordinator, CoordinatorCrash, Participant, transfer


def bank():
    ps = {n: Participant(n, b) for n, b in (("alice", 100), ("bob", 50), ("fees", 0))}
    return Coordinator(ps), ps


def show(ps, note=""):
    print("   ", {n: (p.balance, dict(p.locks)) for n, p in ps.items()}, note)


print("1) happy path: alice -> bob 30, fee 2")
c, ps = bank(); print("   ", transfer(c, "t1", "alice", "bob", 30, "fees", 2)); show(ps)

print("2) insufficient funds: one NO aborts everyone, nothing changes")
c, ps = bank(); print("   ", transfer(c, "t1", "alice", "bob", 500)); show(ps)

print("3) participant crashes AFTER voting YES, coordinator is fine: it recovers by asking")
c, ps = bank()
ps["bob"].prepare("t1", 30); ps["alice"].prepare("t1", -30)          # both voted YES (log written)
c.log += [("BEGIN", "t1"), ("COMMIT", "t1")]                          # decision logged, bob dies before hearing it
ps["bob"].crash(); ps["alice"].commit("t1")
print("    bob down, alice committed:"); show(ps)
print("    bob restarts, in doubt:", ps["bob"].restart(c)); show(ps)

print("4) THE BLOCKING PROBLEM: bob voted YES, then coordinator AND bob are down")
c, ps = bank()
try:
    c.run("t1", {"alice": -30, "bob": 30}, crash_after_decision=True)
except CoordinatorCrash as e:
    print("    coordinator died:", e)
ps["bob"].crash()
print("    bob restarts while coordinator is down; in doubt:", ps["bob"].restart(c))
print("    a new payment to bob right now:", end=" ")
c2 = Coordinator(ps, log=[]); print(transfer(c2, "t2", "alice", "bob", 1), "(bob's account is locked by t1)")
c.restart(); print("    coordinator back; bob asks again, in doubt:", ps["bob"].restart(c)); show(ps)
