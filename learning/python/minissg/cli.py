"""python cli.py build [--posts-dir posts] [--output-dir output]
   python cli.py serve [--output-dir output] [--port 8000]
   python cli.py build --watch"""
from __future__ import annotations

import argparse
import functools
import http.server
import sys
import threading
import time
from pathlib import Path

from ssg import SiteError, build

HERE = Path(__file__).parent


def add_common(p: argparse.ArgumentParser) -> None:
    p.add_argument("--output-dir", type=Path, default=Path("output"))


def run_build(a) -> int:
    def once() -> None:
        r = build(a.posts_dir, a.templates_dir, a.output_dir, a.title, force=a.force)
        print(f"built {len(r.built)}, unchanged {len(r.skipped)}, removed {len(r.removed)} -> {a.output_dir}/", flush=True)

    try:
        once()
    except SiteError as e:
        print(f"error: {e}", file=sys.stderr)
        if not a.watch:
            return 1
    if a.watch:
        return watch(a, once)
    return 0


def watch(a, once) -> int:
    from watchdog.events import FileSystemEventHandler
    from watchdog.observers import Observer

    dirty = threading.Event()

    class Handler(FileSystemEventHandler):
        def on_any_event(self, event):
            if not event.is_directory:
                dirty.set()

    obs = Observer()
    for d in (a.posts_dir, a.templates_dir):
        obs.schedule(Handler(), str(d), recursive=True)
    obs.start()
    print("watching for changes (Ctrl+C to stop)", flush=True)
    try:
        while True:
            dirty.wait()
            time.sleep(0.2)                       # debounce: editors write several events per save
            dirty.clear()
            try:
                once()
            except SiteError as e:
                print(f"error: {e}", file=sys.stderr)   # keep watching; fix the file and save again
    except KeyboardInterrupt:
        pass
    finally:
        obs.stop(); obs.join()
    return 0


def run_serve(a) -> int:
    if not a.output_dir.is_dir():
        print(f"error: {a.output_dir} does not exist; run 'build' first", file=sys.stderr)
        return 1
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(a.output_dir))
    with http.server.ThreadingHTTPServer(("127.0.0.1", a.port), handler) as srv:     # loopback only
        print(f"serving {a.output_dir}/ at http://127.0.0.1:{a.port}/ (Ctrl+C to stop)")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="minissg", description="Markdown -> static site")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build", help="render posts to HTML")
    b.add_argument("--posts-dir", type=Path, default=HERE / "posts")
    b.add_argument("--templates-dir", type=Path, default=HERE / "templates")
    b.add_argument("--title", default="My Site")
    b.add_argument("--force", action="store_true", help="ignore the incremental manifest")
    b.add_argument("--watch", action="store_true", help="rebuild when posts or templates change")
    add_common(b)
    b.set_defaults(fn=run_build)
    s = sub.add_parser("serve", help="preview the output locally")
    s.add_argument("--port", type=int, default=8000)
    add_common(s)
    s.set_defaults(fn=run_serve)
    a = ap.parse_args(argv)
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
