"""Docker-free simulation: weighted routing + the real CanaryController.

    python simulate.py
"""
import random

from canary import ROLLBACK, DONE, PROMOTE, CanaryController


def run(v2_fail_rate: float, seed: int = 7, requests: int = 20_000) -> None:
    rng = random.Random(seed)
    ctl = CanaryController()
    hit_v2 = bad_v2 = 0
    print(f"--- v2 failure rate {v2_fail_rate:.0%} ---")
    for _ in range(requests):
        if rng.random() * 100 >= ctl.canary_percent:   # served by v1 (stable)
            continue
        hit_v2 += 1
        ok = rng.random() >= v2_fail_rate
        bad_v2 += not ok
        action = ctl.record(ok)
        if action in (PROMOTE, ROLLBACK):
            print(f"{action:8} -> canary {ctl.canary_percent}% (v2 saw {hit_v2} reqs, {bad_v2} errors)")
        if action in (ROLLBACK, DONE):
            break
    print(f"users hit by buggy v2: {bad_v2}\n")


if __name__ == "__main__":
    run(0.0)
    run(0.5)
