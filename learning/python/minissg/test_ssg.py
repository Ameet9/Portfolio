import functools
import http.server
import threading
import urllib.request
from pathlib import Path

import pytest

import cli
from ssg import SiteError, build, load_posts, slugify

HERE = Path(__file__).parent
TEMPLATES = HERE / "templates"


def write(d: Path, name: str, text: str) -> Path:
    p = d / name
    p.write_text(text, encoding="utf-8")
    return p


@pytest.fixture
def site(tmp_path):
    posts = tmp_path / "posts"; posts.mkdir()
    write(posts, "a-first.md", "---\ntitle: First\ndate: 2026-01-01\n---\nhello **bold**")
    write(posts, "b-second.md", "---\ntitle: Second\ndate: 2026-03-01\n---\nbody")
    return posts, tmp_path / "out"


def run(site, **kw):
    posts, out = site
    return build(posts, TEMPLATES, out, "T", **kw)


def test_builds_posts_and_index_newest_first(site):
    r = run(site)
    out = site[1]
    assert sorted(r.built) == ["a-first", "b-second"]
    assert "<strong>bold</strong>" in (out / "a-first.html").read_text()
    index = (out / "index.html").read_text()
    assert index.index("Second") < index.index("First")           # newest first
    assert 'href="b-second.html"' in index


def test_post_page_is_wrapped_in_the_shared_layout(site):
    run(site)
    html = (site[1] / "a-first.html").read_text()
    assert "<!doctype html>" in html and "Built with MiniSSG" in html and "<title>First - T</title>" in html


def test_title_is_escaped(tmp_path):
    posts = tmp_path / "p"; posts.mkdir()
    write(posts, "x.md", '---\ntitle: "<script>alert(1)</script>"\ndate: 2026-01-01\n---\ntext')
    build(posts, TEMPLATES, tmp_path / "o")
    for f in ("x.html", "index.html"):
        html = (tmp_path / "o" / f).read_text()
        assert "<script>alert(1)</script>" not in html and "&lt;script&gt;" in html


def test_incremental_rebuild_skips_unchanged_and_rebuilds_changed(site):
    run(site)
    r = run(site)
    assert r.built == [] and sorted(r.skipped) == ["a-first", "b-second"]
    write(site[0], "a-first.md", "---\ntitle: First\ndate: 2026-01-01\n---\nchanged")
    r = run(site)
    assert r.built == ["a-first"] and r.skipped == ["b-second"]
    assert "changed" in (site[1] / "a-first.html").read_text()


def test_template_change_invalidates_everything(site, tmp_path):
    tdir = tmp_path / "tpl"; tdir.mkdir()
    for f in TEMPLATES.glob("*.html"):
        (tdir / f.name).write_text(f.read_text())
    posts, out = site
    build(posts, tdir, out, "T")
    (tdir / "post.html").write_text((tdir / "post.html").read_text() + "<!-- v2 -->")
    r = build(posts, tdir, out, "T")
    assert sorted(r.built) == ["a-first", "b-second"]


def test_deleted_post_is_removed_from_output_and_index(site):
    run(site)
    (site[0] / "b-second.md").unlink()
    r = run(site)
    assert r.removed == ["b-second"] and not (site[1] / "b-second.html").exists()
    assert "Second" not in (site[1] / "index.html").read_text()


def test_force_rebuilds_everything(site):
    run(site)
    assert len(run(site, force=True).built) == 2


@pytest.mark.parametrize("front,msg", [
    ("date: 2026-01-01", "title"),
    ("title: X", "date"),
    ("title: X\ndate: not-a-date", "date"),
    ("title: ''\ndate: 2026-01-01", "title"),
    ("title: [unclosed\ndate: 2026-01-01", "frontmatter"),
])
def test_bad_frontmatter_gives_a_clear_site_error(tmp_path, front, msg):
    posts = tmp_path / "p"; posts.mkdir()
    write(posts, "bad.md", f"---\n{front}\n---\nbody")
    with pytest.raises(SiteError, match=msg):
        build(posts, TEMPLATES, tmp_path / "o")


def test_duplicate_slugs_are_rejected(tmp_path):
    posts = tmp_path / "p"; posts.mkdir()
    for n in ("Hello World.md", "hello-world.md"):
        write(posts, n, "---\ntitle: T\ndate: 2026-01-01\n---\nx")
    with pytest.raises(SiteError, match="both map"):
        load_posts(posts)


def test_slugify_and_path_traversal_safe():
    assert slugify("My Post!! v2") == "my-post-v2"
    assert "/" not in slugify("../../etc/passwd") and ".." not in slugify("../../etc/passwd")
    with pytest.raises(SiteError):
        slugify("!!!")


def test_missing_dirs_are_site_errors(tmp_path):
    with pytest.raises(SiteError):
        build(tmp_path / "nope", TEMPLATES, tmp_path / "o")


def test_empty_site_renders_empty_index(tmp_path):
    posts = tmp_path / "p"; posts.mkdir()
    build(posts, TEMPLATES, tmp_path / "o")
    assert "No posts yet" in (tmp_path / "o" / "index.html").read_text()


def test_cli_build_and_error_exit_code(tmp_path, capsys):
    posts = tmp_path / "p"; posts.mkdir()
    write(posts, "a.md", "---\ntitle: A\ndate: 2026-01-01\n---\nx")
    assert cli.main(["build", "--posts-dir", str(posts), "--output-dir", str(tmp_path / "o")]) == 0
    assert "built 1" in capsys.readouterr().out
    write(posts, "b.md", "no frontmatter at all")
    assert cli.main(["build", "--posts-dir", str(posts), "--output-dir", str(tmp_path / "o")]) == 1
    assert "error:" in capsys.readouterr().err


def test_serve_subcommand_requires_built_output(tmp_path, capsys):
    assert cli.main(["serve", "--output-dir", str(tmp_path / "missing")]) == 1


def test_served_directory_returns_the_site(site):
    run(site)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(site[1]))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        body = urllib.request.urlopen(f"http://127.0.0.1:{srv.server_port}/index.html", timeout=5).read().decode()
        assert "First" in body
    finally:
        srv.shutdown(); srv.server_close()
