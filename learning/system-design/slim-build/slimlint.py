"""Static checks for the Docker image-size lessons: what a Dockerfile *says*, not what `docker build` produces.

No Docker daemon is needed. `lint()` parses a Dockerfile into stages and reports findings; `context_size()` applies a
.dockerignore (documented subset of its syntax) to a directory and totals the bytes that would be sent as build context.
"""
from __future__ import annotations

import fnmatch
import os
import re
from dataclasses import dataclass, field
from pathlib import PurePosixPath

SLIM_HINTS = ("slim", "alpine", "distroless", "scratch", "busybox")


@dataclass
class Instruction:
    op: str
    args: str
    line: int


@dataclass
class Stage:
    base: str
    name: str | None
    instructions: list[Instruction] = field(default_factory=list)

    @property
    def tag(self) -> str | None:
        ref = self.base.split("@")[0]
        last = ref.rsplit("/", 1)[-1]
        return last.split(":", 1)[1] if ":" in last else None


@dataclass(frozen=True)
class Finding:
    rule: str
    message: str
    line: int = 0


def parse(text: str) -> list[Stage]:
    """Join `\\` continuations, drop comments/blank lines, split into stages at each FROM."""
    logical: list[tuple[int, str]] = []
    buf, start = "", 0
    for no, raw in enumerate(text.splitlines(), 1):
        line = raw.rstrip()
        if line.lstrip().startswith("#") or (not buf and not line.strip()):
            continue  # comments (also inside a continued instruction) and blank lines between instructions
        if not buf:
            start = no
        if line.endswith("\\"):
            buf += line[:-1] + " "
            continue
        logical.append((start, (buf + line).strip()))
        buf = ""
    if buf:
        logical.append((start, buf.strip()))

    stages: list[Stage] = []
    for no, line in logical:
        op, _, args = line.partition(" ")
        op = op.upper()
        if op == "FROM":
            m = re.match(r"(?:--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?\s*$", args.strip(), re.I)
            if not m:
                raise ValueError(f"line {no}: cannot parse FROM {args!r}")
            stages.append(Stage(m.group(1), m.group(2)))
        elif stages:
            stages[-1].instructions.append(Instruction(op, args.strip(), no))
        elif op != "ARG":
            raise ValueError(f"line {no}: {op} before the first FROM")
    if not stages:
        raise ValueError("no FROM instruction")
    return stages


def _copy_sources(ins: Instruction) -> list[str]:
    parts = [p for p in ins.args.split() if not p.startswith("--")]
    return parts[:-1]


def lint(text: str, dockerignore: str | None = None) -> list[Finding]:
    stages = parse(text)
    out: list[Finding] = []
    final = stages[-1]

    for st in stages:
        if st.base.lower() != "scratch" and (st.tag is None or st.tag == "latest") and "@sha256:" not in st.base \
                and st.base not in {s.name for s in stages if s.name}:
            out.append(Finding("unpinned-base", f"base image {st.base!r} has no pinned tag (or uses :latest)"))

    base_is_slim = any(h in (final.tag or "") or h in final.base for h in SLIM_HINTS)
    if not base_is_slim and final.base not in {s.name for s in stages if s.name}:
        out.append(Finding("full-base-runtime", f"final stage uses the full image {final.base!r}; prefer a slim/distroless base"))

    if len(stages) == 1:
        out.append(Finding("single-stage", "one stage: build tools, caches and sources all end up in the final image"))
    elif not any(i.op == "COPY" and "--from" in i.args for i in final.instructions):
        out.append(Finding("stage-unused", "final stage never COPYs --from a builder stage"))

    for st in stages:
        broad_copy_line = None
        for i in st.instructions:
            if i.op in ("COPY", "ADD") and "--from" not in i.args:
                srcs = _copy_sources(i)
                if broad_copy_line is None and any(s in (".", "./", "*") for s in srcs):
                    broad_copy_line = i.line
            if i.op == "RUN" and re.search(r"\b(pip3?|npm|yarn|pnpm)\s+(install|ci|add)\b", i.args):
                if broad_copy_line is not None:
                    out.append(Finding("cache-order", f"dependencies are installed after COPY . (line {broad_copy_line}): any source edit busts the install layer", i.line))
                if re.search(r"\bpip3?\s+install\b", i.args) and "--no-cache-dir" not in i.args \
                        and not any(e.op == "ENV" and "PIP_NO_CACHE_DIR" in e.args for e in st.instructions):
                    out.append(Finding("pip-cache", "pip install without --no-cache-dir keeps the wheel cache in the layer", i.line))
            if i.op == "RUN" and "apt-get install" in i.args:
                if "--no-install-recommends" not in i.args:
                    out.append(Finding("apt-recommends", "apt-get install without --no-install-recommends", i.line))
                if "/var/lib/apt/lists" not in i.args:
                    out.append(Finding("apt-lists", "apt lists are not removed in the same RUN layer", i.line))

    users = [i for i in final.instructions if i.op == "USER"]
    if not users or users[-1].args.split(":")[0] in ("root", "0"):
        out.append(Finding("root-user", "final stage runs as root; add a non-root USER"))

    if dockerignore is not None:
        have = {ln.strip().rstrip("/") for ln in dockerignore.splitlines() if ln.strip() and not ln.startswith("#")}
        for must in (".git", "__pycache__", ".venv"):
            if not any(must in h for h in have):
                out.append(Finding("dockerignore-missing", f".dockerignore does not exclude {must}"))
    return out


def rules(findings: list[Finding]) -> set[str]:
    return {f.rule for f in findings}


# ---- .dockerignore (subset) -----------------------------------------------------------------------------------------

def _pattern_to_regex(pat: str) -> re.Pattern:
    """Docker matches patterns against the whole path relative to the context root. Supports *, ?, ** and a leading
    `!` handled by the caller. A pattern also excludes everything beneath a matched directory."""
    pat = pat.strip().lstrip("/").rstrip("/")
    i, out = 0, ""
    while i < len(pat):
        c = pat[i]
        if pat[i:i + 3] == "**/":
            out += "(?:.*/)?"
            i += 3
        elif pat[i:i + 2] == "**":
            out += ".*"
            i += 2
        elif c == "*":
            out += "[^/]*"
            i += 1
        elif c == "?":
            out += "[^/]"
            i += 1
        else:
            out += re.escape(c)
            i += 1
    return re.compile("^" + out + "(?:/.*)?$")


def is_ignored(path: str, dockerignore: str) -> bool:
    """Last matching pattern wins; `!pattern` re-includes."""
    ignored = False
    for raw in dockerignore.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        negate = line.startswith("!")
        if _pattern_to_regex(line[1:] if negate else line).match(path):
            ignored = not negate
    return ignored


def context_size(root: str, dockerignore: str = "") -> tuple[int, int]:
    """(file_count, bytes) that `docker build` would send from `root` given the .dockerignore text."""
    files = total = 0
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = PurePosixPath(os.path.relpath(dirpath, root).replace(os.sep, "/"))  # "." for the root; "." / x == x
        for name in filenames:
            rel = str(rel_dir / name)
            if not is_ignored(rel, dockerignore):
                files += 1
                total += os.path.getsize(os.path.join(dirpath, name))
    return files, total
