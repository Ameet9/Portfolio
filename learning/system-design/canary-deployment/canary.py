"""Canary controller: decides, from observed canary results, to hold, promote or roll back.

Pure logic (no I/O) lives in CanaryController so it is unit-testable;
render_upstream/apply_weights are the thin Nginx edge.
"""
from __future__ import annotations

import subprocess
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path

HOLD, PROMOTE, ROLLBACK, DONE = "HOLD", "PROMOTE", "ROLLBACK", "DONE"


@dataclass
class CanaryController:
    """Sliding window of canary outcomes -> rollback / ramp decision."""

    window: int = 50              # last N canary responses considered
    min_samples: int = 20         # do not judge on too little evidence
    error_threshold: float = 0.10
    steps: tuple[int, ...] = (10, 25, 50, 100)
    step_index: int = 0
    rolled_back: bool = False
    _results: deque = field(default_factory=deque)

    def __post_init__(self) -> None:
        self._results = deque(maxlen=self.window)

    @property
    def canary_percent(self) -> int:
        return 0 if self.rolled_back else self.steps[self.step_index]

    @property
    def error_rate(self) -> float:
        return 0.0 if not self._results else self._results.count(False) / len(self._results)

    def record(self, ok: bool) -> str:
        """Record one canary response and return the action to take."""
        if self.rolled_back:
            return ROLLBACK
        self._results.append(ok)
        if len(self._results) < self.min_samples:
            return HOLD
        if self.error_rate > self.error_threshold:
            self.rolled_back = True
            return ROLLBACK
        if self.step_index == len(self.steps) - 1:
            return DONE
        # Healthy window: ramp up and judge the next step on fresh evidence.
        self.step_index += 1
        self._results.clear()
        return PROMOTE


def render_upstream(canary_percent: int, v1: str = "api-v1:5000", v2: str = "api-v2:5000") -> str:
    """Nginx rejects weight=0, so a rolled-back canary is marked `down` instead."""
    if canary_percent <= 0:
        return f"upstream backend {{\n    server {v1};\n    server {v2} down;\n}}\n"
    return (
        "upstream backend {\n"
        f"    server {v1} weight={100 - canary_percent};\n"
        f"    server {v2} weight={canary_percent};\n}}\n"
    )


def apply_weights(canary_percent: int, conf: Path, container: str = "canary-nginx") -> None:
    """Rewrite upstream.conf and reload Nginx gracefully (no dropped connections)."""
    conf.write_text(render_upstream(canary_percent))
    subprocess.run(["docker", "exec", container, "nginx", "-s", "reload"], check=True)
