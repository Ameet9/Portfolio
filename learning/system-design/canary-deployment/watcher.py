"""Probe the live stack through Nginx, watch v2's error rate, ramp or roll back.

    python watcher.py --url http://localhost:8080/health
"""
import argparse
import json
import time
import urllib.error
import urllib.request
from pathlib import Path

from canary import PROMOTE, ROLLBACK, DONE, CanaryController, apply_weights


def probe(url: str) -> tuple[str, bool]:
    """Return (version that answered, success?). Network failures count as errors."""
    try:
        with urllib.request.urlopen(url, timeout=2) as resp:
            return json.load(resp).get("version", "?"), True
    except urllib.error.HTTPError as err:
        try:
            return json.load(err).get("version", "?"), False
        except Exception:
            return "?", False
    except Exception:
        return "?", False


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--url", default="http://localhost:8080/health")
    p.add_argument("--conf", default=str(Path(__file__).parent / "nginx" / "upstream.conf"))
    p.add_argument("--interval", type=float, default=0.05)
    args = p.parse_args()

    ctl = CanaryController()
    conf = Path(args.conf)
    print(f"canary at {ctl.canary_percent}%")
    while True:
        version, ok = probe(args.url)
        if version != "v2":      # only canary responses are evidence about the canary
            time.sleep(args.interval)
            continue
        action = ctl.record(ok)
        if action in (PROMOTE, ROLLBACK):
            apply_weights(ctl.canary_percent, conf)
            print(f"{action}: canary now {ctl.canary_percent}% (error rate {ctl.error_rate:.0%})")
            if action == ROLLBACK:
                return
        elif action == DONE:
            print("canary fully promoted")
            return
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
