"""The debugging story: a buggy writer overdraws an account; the event log shows exactly which event."""
from ledger import Ledger

led = Ledger(snapshot_every=5)
led.deposit("acme", 10_000)
led.withdraw("acme", 2_500)
led.deposit("acme", 1_000)
led.append_unchecked("acme", "Withdrawn", 9_500)     # <- the bug: no balance check (balance was 8,500)
led.deposit("acme", 500)

print("balance:", led.balance("acme"), "cents")        # negative: something is wrong
print("history:")
for e in led.history("acme"):
    print(f"  #{e.seq} {e.event_type:<9} {e.amount:>6}  id={e.event_id[:8]}")
print("audit (events that left the balance negative):")
offenders = led.audit("acme")
for e, bal in offenders:
    print(f"  #{e.seq} {e.event_type} {e.amount} -> running balance {bal}")
print(f"first offender: event #{offenders[0][0].seq} (id {offenders[0][0].event_id[:8]})")
print("balance just before the offender (as of #3):", led.balance_at("acme", 3))

big = Ledger(snapshot_every=50)
for i in range(2_030):
    big.deposit("big", 100)
big.balance("big", use_snapshot=False); full = big.events_replayed
big.balance("big"); snap = big.events_replayed
print(f"\n2,030-event account: full replay folds {full} events, with snapshot {snap}; same balance: "
      f"{big.balance('big') == big.balance('big', use_snapshot=False)}")
