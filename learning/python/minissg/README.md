# MiniSSG: Markdown -> static site

```bash
pip install -r requirements.txt
pytest                                           # 19 tests
python cli.py build --title "My Site"            # posts/ + templates/ -> output/
python cli.py build --watch                      # rebuild on every save
python cli.py serve --port 8000                  # preview at http://127.0.0.1:8000/
```
Posts are `posts/*.md` with frontmatter (`title`, `date: 2026-11-04`). `templates/` holds `base.html` (layout), `post.html`, `index.html`.

## Pipeline (`ssg.py`)
read files -> `load_post` (frontmatter + Markdown -> HTML) -> `load_posts` (validate, dedupe slugs, sort newest first) -> Jinja2 render -> write. `cli.py` is a thin `argparse` layer with `build` and `serve` subcommands.

## Decisions
- **Autoescape on.** Titles and every `{{ variable }}` are HTML-escaped (test: a `<script>` title is escaped on the post page and the index). Post *bodies* are inserted with `|safe` because they are the author's own Markdown; raw HTML in a post passes through. Do not feed it untrusted content.
- **Incremental builds.** `output/.minissg-manifest.json` stores a SHA-256 per post plus a digest of all templates and the site title. Unchanged posts are skipped; any template or title change rebuilds everything (tested); deleted posts are removed from the output; `--force` ignores the manifest. Hash-based, not mtime-based, so a `git checkout` that touches mtimes doesn't cause rebuilds. The index is re-rendered each build (cheap).
- **Slugs** come from the filename, lowercased and reduced to `[a-z0-9-]`, so `../x` can't escape the output directory; two files mapping to one slug is an error.
- **Author errors, not tracebacks**: missing/blank title, bad date, broken YAML, missing directories print `error: ...` and exit 1. In `--watch` mode an error is reported and watching continues (tried by hand: broke a post, saw the error, fixed it, page rebuilt).
- **Serve** binds `127.0.0.1` only, via the stdlib server. `--watch` uses `watchdog` with a 200 ms debounce because editors emit several events per save.

## Limits
No live-reload of the browser (watch rebuilds files; you still refresh), no pagination/tags/RSS, no draft flag, flat output (no nested post folders), the watch loop is only manually tested, and a Markdown parse error inside a post body is not possible (Markdown accepts any text).
