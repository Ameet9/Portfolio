import random

from model import Group, Topic, partition_for

rng = random.Random(1)
topic = Topic("orders", 3)
for i in range(200):
    topic.append(f"user-{rng.randint(1, 10)}", {"order_id": i})
print("log sizes per partition:", [topic.end_offset(p) for p in range(3)])
print("keys -> partitions:", {f"user-{u}": partition_for(f"user-{u}", 3) for u in range(1, 11)})

g = Group(topic, "order-processors", strategy="range")
a, b = g.join("A"), g.join("B")
print("\nA and B in group:", {m: c.assigned for m, c in g.members.items()}, "generation", g.generation)
done = a.poll(30) + b.poll(30)
a.commit(); b.commit()
print(f"processed+committed {len(done)}; lag per partition: {g.lag()}")
b.poll(5)                                           # B fetches 5 more but crashes before committing
rb = g.leave("B")
print(f"\nB crashed -> rebalance gen {rb.generation}: {rb.assignment}, moved {rb.moved}, stopped {rb.stopped}")
rest = a.poll(1000)
print(f"A now reads everything left: {len(rest)} records; B's 5 uncommitted records among them were redelivered (at-least-once)")

fan = Group(topic, "analytics", strategy="roundrobin"); c = fan.join("X")
print(f"\nsecond group 'analytics' independently reads all {len(c.poll(10_000))} records (fan-out); topic still holds {sum(map(len, topic.logs))}")

print("\nrebalance cost, 6 partitions, members A,B,C then B leaves:")
t6 = Topic("t", 6)
for strat, coop in (("range", False), ("roundrobin", False), ("sticky", True)):
    gg = Group(t6, f"g-{strat}", strategy=strat, cooperative=coop)
    for m in "ABC":
        gg.join(m)
    rb = gg.leave("B")
    print(f"  {strat:<10}{'(cooperative)' if coop else '(eager)':<14} -> {rb.assignment}  moved {rb.moved}, stopped {rb.stopped}")
