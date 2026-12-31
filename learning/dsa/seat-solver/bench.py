import time
from seatsolver import solve_backtrack, solve_bitmask, count_bitmask, count_symmetric
print(f"{'N':>3} {'solutions':>10} {'backtrack s':>12} {'bitmask s':>10} {'count s':>9} {'symmetric s':>12}")
for n in (8, 9, 10, 11, 12):
    row = []
    for f in (solve_backtrack, solve_bitmask, count_bitmask, count_symmetric):
        t = time.perf_counter(); r = f(n); row.append(time.perf_counter() - t)
        if f is solve_backtrack: sols = len(r)
    print(f"{n:>3} {sols:>10} {row[0]:>12.3f} {row[1]:>10.3f} {row[2]:>9.3f} {row[3]:>12.3f}")
