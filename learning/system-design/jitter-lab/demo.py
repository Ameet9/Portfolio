"""Compare retry strategies for 500 clients that all fail at once. Run: python demo.py"""
from jitter import STRATEGIES, ascii_histogram, simulate

print("500 clients start together; the server takes 50 requests per 100 ms; max 10 attempts each")
print("(retry peak = most retries landing in one 100 ms bucket; the first burst of 500 is the same for everyone)\n")
print(f"{'strategy':<13}{'retry peak':>11}{'total reqs':>12}{'mean tries':>11}{'gave up':>9}{'finished at':>13}")
for name, make in STRATEGIES.items():
    r = simulate(make(0.2) if name != "fixed" else make(1.0), name, clients=500, capacity_per_bucket=50, max_attempts=10, seed=1)
    print(f"{name:<13}{r.retry_peak:>11}{r.total_requests:>12}{r.mean_attempts:>11.2f}{r.gave_up:>9}{r.finish_time:>12.1f}s")
print("\nexponential (no jitter), first buckets:")
print(ascii_histogram(simulate(STRATEGIES["exponential"](0.2), "exp", clients=500, capacity_per_bucket=50, max_attempts=10, seed=1), max_rows=8))
print("\nfull jitter, first buckets:")
print(ascii_histogram(simulate(STRATEGIES["full"](0.2), "full", clients=500, capacity_per_bucket=50, max_attempts=10, seed=1), max_rows=8))
