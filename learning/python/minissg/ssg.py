"""MiniSSG core: read -> parse -> transform -> render -> write, each stage separately testable."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path

import frontmatter
import markdown
from jinja2 import Environment, FileSystemLoader, select_autoescape

MANIFEST = ".minissg-manifest.json"
SLUG_RE = re.compile(r"[^a-z0-9]+")


class SiteError(Exception):
    """Author-facing problem (bad frontmatter, duplicate slug...). The CLI prints it, no traceback."""


@dataclass(frozen=True)
class Post:
    slug: str
    title: str
    date: dt.date
    html: str
    source: Path
    digest: str

    @property
    def filename(self) -> str:
        return f"{self.slug}.html"


def slugify(stem: str) -> str:
    slug = SLUG_RE.sub("-", stem.lower()).strip("-")
    if not slug:
        raise SiteError(f"cannot derive a slug from filename {stem!r}")
    return slug


def parse_date(value: object, path: Path) -> dt.date:
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, dt.date):
        return value
    try:
        return dt.date.fromisoformat(str(value))
    except ValueError:
        raise SiteError(f"{path.name}: 'date' must look like 2026-11-04, got {value!r}")


def load_post(path: Path) -> Post:
    raw = path.read_bytes()
    try:
        doc = frontmatter.loads(raw.decode("utf-8"))
    except Exception as e:                           # yaml errors, bad encoding
        raise SiteError(f"{path.name}: could not parse frontmatter ({type(e).__name__})")
    title = doc.metadata.get("title")
    if not isinstance(title, str) or not title.strip():
        raise SiteError(f"{path.name}: frontmatter needs a non-empty 'title'")
    if "date" not in doc.metadata:
        raise SiteError(f"{path.name}: frontmatter needs a 'date'")
    html = markdown.markdown(doc.content, extensions=["fenced_code", "tables"])
    return Post(slugify(path.stem), title.strip(), parse_date(doc.metadata["date"], path), html, path,
                hashlib.sha256(raw).hexdigest())


def load_posts(posts_dir: Path) -> list[Post]:
    files = sorted(posts_dir.glob("*.md"))
    posts = [load_post(f) for f in files]
    seen: dict[str, Path] = {}
    for p in posts:
        if p.slug in seen:
            raise SiteError(f"{p.source.name} and {seen[p.slug].name} both map to '{p.slug}.html'")
        seen[p.slug] = p.source
    return sorted(posts, key=lambda p: (p.date, p.title), reverse=True)     # newest first


def make_env(templates_dir: Path) -> Environment:
    # Autoescape ON: {{ title }} is escaped. Post BODY is rendered with |safe because it is the
    # author's own Markdown (raw HTML in it is passed through on purpose; don't feed it untrusted input).
    return Environment(loader=FileSystemLoader(templates_dir), autoescape=select_autoescape(["html"]),
                       trim_blocks=True, lstrip_blocks=True)


def templates_digest(templates_dir: Path) -> str:
    h = hashlib.sha256()
    for f in sorted(templates_dir.glob("*.html")):
        h.update(f.name.encode()); h.update(f.read_bytes())
    return h.hexdigest()


@dataclass
class BuildResult:
    built: list[str]
    skipped: list[str]
    removed: list[str]


def build(posts_dir: Path, templates_dir: Path, output_dir: Path, site_title: str = "My Site", force: bool = False) -> BuildResult:
    if not posts_dir.is_dir():
        raise SiteError(f"posts directory not found: {posts_dir}")
    if not templates_dir.is_dir():
        raise SiteError(f"templates directory not found: {templates_dir}")
    posts = load_posts(posts_dir)
    env = make_env(templates_dir)
    try:
        post_tpl, index_tpl = env.get_template("post.html"), env.get_template("index.html")
    except Exception as e:
        raise SiteError(f"template problem: {e}")
    output_dir.mkdir(parents=True, exist_ok=True)

    mpath = output_dir / MANIFEST
    old = json.loads(mpath.read_text()) if mpath.exists() and not force else {}
    tdig = templates_digest(templates_dir)
    if old.get("templates") != tdig or old.get("site_title") != site_title:
        old = {}                                      # a template/title change invalidates every page

    prev_posts: dict = old.get("posts", {})
    built, skipped = [], []
    for p in posts:
        out = output_dir / p.filename
        if prev_posts.get(p.slug) == p.digest and out.exists():
            skipped.append(p.slug)                    # incremental: unchanged source + same templates
            continue
        out.write_text(post_tpl.render(post=p, site_title=site_title), encoding="utf-8")
        built.append(p.slug)

    current = {p.slug for p in posts}
    removed = []
    for slug in prev_posts:
        if slug not in current:
            (output_dir / f"{slug}.html").unlink(missing_ok=True)
            removed.append(slug)

    (output_dir / "index.html").write_text(index_tpl.render(posts=posts, site_title=site_title), encoding="utf-8")
    mpath.write_text(json.dumps({"templates": tdig, "site_title": site_title,
                                 "posts": {p.slug: p.digest for p in posts}}, indent=2))
    return BuildResult(built, skipped, removed)
