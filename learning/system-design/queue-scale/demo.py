"""Static pools vs the autoscaler on a traffic burst. python demo.py"""
from queuescale import Policy, burst, simulate

arr = burst(base=20, peak=400, start=60, end=180)          # msgs/s; one worker drains 25 msgs/s
pol = Policy(msgs_per_replica=100, min_replicas=1, max_replicas=20, max_up_step=5, down_window_s=60)
rows = [simulate("static 2 workers", arr, 600, 25, static=2),
        simulate("static 20 workers", arr, 600, 25, static=20),
        simulate("autoscaled 1..20", arr, 600, 25, policy=pol)]
print(f"{'strategy':<20} {'max depth':>9} {'avg depth':>9} {'max wait s':>10} {'worker-seconds':>14} {'peak workers':>12} {'changes':>7} {'left':>6}")
for r in rows:
    print(f"{r.name:<20} {r.max_depth:>9} {r.avg_depth:>9.0f} {r.max_wait_s:>10.1f} {r.replica_seconds:>14.0f} {r.max_replicas:>12} {r.changes:>7} {r.final_depth:>6}")
