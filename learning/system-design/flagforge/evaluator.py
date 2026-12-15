"""Pure flag evaluation: no I/O, no clock, no randomness. Same inputs, same answer, always."""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Flag:
    key: str
    enabled: bool = False
    rollout_percentage: int = 0
    user_allowlist: tuple[str, ...] = ()
    killed: bool = False
    version: int = 1
    allow_set: frozenset[str] = field(init=False, repr=False, compare=False, default=frozenset())

    def __post_init__(self) -> None:                      # O(1) allowlist membership for lists with thousands of ids
        object.__setattr__(self, "allow_set", frozenset(self.user_allowlist))


def bucket(flag_key: str, user_id: str) -> int:
    """Deterministic bucket 0-99 for (flag, user). The ':' separator prevents ('1','23') colliding with ('12','3'),
    and salting with the flag key makes buckets independent across flags (user 7 isn't always 'in the first 30%')."""
    digest = hashlib.sha256(f"{flag_key}:{user_id}".encode()).digest()
    return int.from_bytes(digest[:8], "big") % 100


def evaluate(flag: Flag | None, user_id: str) -> tuple[bool, str]:
    """Order matters: kill switch > missing/disabled > explicit allowlist > percentage rollout."""
    if flag is None:
        return False, "not_found"
    if flag.killed:
        return False, "killed"                            # beats even the allowlist: an emergency means off for everyone
    if not flag.enabled:
        return False, "disabled"
    if user_id in flag.allow_set:
        return True, "allowlist"
    if bucket(flag.key, user_id) < flag.rollout_percentage:
        return True, "rollout"
    return False, "rollout_excluded"
