"""Lifecycle demo in real time: 5 leases, natural expiry, one renewal, one manual revoke."""
import time
from vault import LeaseError, Vault

v = Vault()
plan = {"short-1s": 1, "short-2s": 2, "renewed": 2, "revoked": 30, "long": 30}
leases = {name: v.issue(ttl) for name, ttl in plan.items()}
print("issued:", {n: l.username for n, (l, _) in leases.items()})

time.sleep(1.0)
v.renew(leases["renewed"][0].lease_id, 10)                   # extend before it dies
v.revoke(leases["revoked"][0].lease_id)                       # incident: kill now
print("t=1s  renewed 'renewed' (+10s), revoked 'revoked'; sweep ->", v.sweep(), "expired")
time.sleep(1.5)
print("t=2.5s sweep ->", v.sweep(), "expired")
try:
    v.renew(leases["short-1s"][0].lease_id)
except LeaseError as e:
    print("renew of an expired lease ->", e.code, "(HTTP 410)")

print(f"\n{'lease':<10} {'state':<8} can log in?")
for n, (l, pw) in leases.items():
    print(f"{n:<10} {v.get(l.lease_id).state(v.clock()):<8} {v.connect(l.username, pw)}")
print("\ncredentials still present in the target database:", v.target.user_count(), "(2 expected)")
