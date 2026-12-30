"""PyFlask-Lite: a tiny WSGI micro framework (routing, request/response, hooks, errors).

WSGI in one line: the server calls app(environ, start_response) and iterates the
returned bytes. Everything here is built on that contract, stdlib only.
"""
from __future__ import annotations

import json
import re
from http import HTTPStatus
from typing import Any, Callable
from urllib.parse import parse_qs

MAX_BODY = 1_000_000          # bytes; larger bodies are refused with 413
_CONVERTERS = {"str": (r"[^/]+", str), "int": (r"\d+", int), "path": (r".+", str)}


class HTTPError(Exception):
    def __init__(self, status: int, message: str = "") -> None:
        super().__init__(message or HTTPStatus(status).phrase)
        self.status, self.message = status, message or HTTPStatus(status).phrase


class Request:
    def __init__(self, environ: dict) -> None:
        self.environ = environ
        self.method = environ.get("REQUEST_METHOD", "GET").upper()
        self.path = environ.get("PATH_INFO", "/") or "/"
        self.query = {k: v[-1] for k, v in parse_qs(environ.get("QUERY_STRING", "")).items()}
        self.headers = {k[5:].replace("_", "-").title(): v for k, v in environ.items() if k.startswith("HTTP_")}
        for k in ("CONTENT_TYPE", "CONTENT_LENGTH"):
            if environ.get(k):
                self.headers[k.replace("_", "-").title()] = environ[k]
        self.view_args: dict[str, Any] = {}
        self._body: bytes | None = None

    @property
    def body(self) -> bytes:
        if self._body is None:
            try:
                length = int(self.environ.get("CONTENT_LENGTH") or 0)
            except ValueError:
                raise HTTPError(400, "bad Content-Length")
            if length < 0:
                raise HTTPError(400, "bad Content-Length")
            if length > MAX_BODY:
                raise HTTPError(413, "body too large")
            self._body = self.environ["wsgi.input"].read(length) if length else b""
        return self._body

    def json(self) -> Any:
        try:
            return json.loads(self.body or b"null")
        except (ValueError, UnicodeDecodeError):
            raise HTTPError(400, "invalid JSON")


class Response:
    def __init__(self, body: str | bytes = b"", status: int = 200, headers: dict[str, str] | None = None,
                 content_type: str = "text/plain; charset=utf-8") -> None:
        self.body = body.encode() if isinstance(body, str) else body
        self.status = status
        self.headers = {"Content-Type": content_type, **(headers or {})}
        for k, v in self.headers.items():          # block header injection (CRLF)
            if any(c in k + v for c in "\r\n"):
                raise ValueError("newline in header")


def json_response(data: Any, status: int = 200) -> Response:
    return Response(json.dumps(data), status, content_type="application/json")


def _compile(rule: str) -> tuple[re.Pattern, dict[str, Callable]]:
    conv: dict[str, Callable] = {}
    def sub(m: re.Match) -> str:
        kind, name = (m.group(1) or "str"), m.group(2)
        if kind not in _CONVERTERS:
            raise ValueError(f"unknown converter {kind!r}")
        conv[name] = _CONVERTERS[kind][1]
        return f"(?P<{name}>{_CONVERTERS[kind][0]})"
    pattern = re.sub(r"<(?:(\w+):)?(\w+)>", sub, re.escape(rule).replace(r"\<", "<").replace(r"\>", ">"))
    return re.compile(f"^{pattern}$"), conv


class App:
    def __init__(self) -> None:
        self._routes: list[tuple[re.Pattern, dict, set[str], Callable]] = []
        self._before: list[Callable[[Request], Response | None]] = []
        self._errors: dict[int, Callable[[HTTPError], Response]] = {}

    def route(self, rule: str, methods: tuple[str, ...] = ("GET",)):
        if not rule.startswith("/"):
            raise ValueError("rule must start with '/'")
        rx, conv = _compile(rule)
        def deco(fn):
            self._routes.append((rx, conv, {m.upper() for m in methods}, fn))
            return fn
        return deco

    def before_request(self, fn):
        self._before.append(fn)
        return fn

    def errorhandler(self, status: int):
        def deco(fn):
            self._errors[status] = fn
            return fn
        return deco

    # -- dispatch --------------------------------------------------------
    def _match(self, req: Request) -> Callable:
        allowed: set[str] = set()
        for rx, conv, methods, fn in self._routes:
            m = rx.match(req.path)
            if not m:
                continue
            if req.method not in methods and not (req.method == "HEAD" and "GET" in methods):
                allowed |= methods
                continue
            try:
                req.view_args = {k: conv[k](v) for k, v in m.groupdict().items()}
            except ValueError:
                continue
            return fn
        if allowed:
            err = HTTPError(405)
            err.allow = ", ".join(sorted(allowed))   # type: ignore[attr-defined]
            raise err
        raise HTTPError(404)

    @staticmethod
    def _coerce(rv: Any) -> Response:
        if isinstance(rv, Response):
            return rv
        if isinstance(rv, (dict, list)):
            return json_response(rv)
        if isinstance(rv, tuple):
            r = App._coerce(rv[0]); r.status = rv[1]; return r
        if isinstance(rv, (str, bytes)):
            return Response(rv)
        raise TypeError(f"view returned unsupported type {type(rv).__name__}")

    def handle(self, req: Request) -> Response:
        try:
            for hook in self._before:
                early = hook(req)
                if early is not None:
                    return self._coerce(early)
            fn = self._match(req)
            return self._coerce(fn(req, **req.view_args))
        except HTTPError as e:
            h = self._errors.get(e.status)
            resp = self._coerce(h(e)) if h else json_response({"error": e.message}, e.status)
            resp.status = e.status
            if getattr(e, "allow", None):
                resp.headers["Allow"] = e.allow
            return resp
        except Exception:                                  # never leak a traceback to the client
            h = self._errors.get(500)
            resp = Response("Internal Server Error", 500) if not h else self._coerce(h(HTTPError(500)))
            resp.status = 500
            return resp

    def __call__(self, environ, start_response):
        req = Request(environ)
        resp = self.handle(req)
        body = b"" if req.method == "HEAD" else resp.body
        resp.headers["Content-Length"] = str(len(body))
        start_response(f"{resp.status} {HTTPStatus(resp.status).phrase}", list(resp.headers.items()))
        return [body]

    def run(self, host: str = "127.0.0.1", port: int = 8000) -> None:   # pragma: no cover
        from wsgiref.simple_server import make_server
        print(f"serving on http://{host}:{port}")
        make_server(host, port, self).serve_forever()


class TestClient:
    __test__ = False   # tell pytest this is not a test class
    """Calls the WSGI app directly: no sockets, fast, deterministic."""

    def __init__(self, app: App) -> None:
        self.app = app

    def request(self, method: str, path: str, body: bytes = b"", headers: dict[str, str] | None = None):
        import io
        path, _, qs = path.partition("?")
        env = {"REQUEST_METHOD": method, "PATH_INFO": path, "QUERY_STRING": qs,
               "wsgi.input": io.BytesIO(body), "CONTENT_LENGTH": str(len(body))}
        for k, v in (headers or {}).items():
            env["HTTP_" + k.upper().replace("-", "_")] = v
        out: dict = {}
        def start(status, hdrs):
            out["status"], out["headers"] = int(status.split()[0]), dict(hdrs)
        chunks = self.app(env, start)
        out["body"] = b"".join(chunks)
        return type("R", (), {"status": out["status"], "headers": out["headers"], "body": out["body"],
                              "text": out["body"].decode(), "json": lambda s: json.loads(s.body)})()

    def get(self, p, **kw): return self.request("GET", p, **kw)
    def post(self, p, data=None, **kw):
        return self.request("POST", p, body=json.dumps(data).encode() if data is not None else b"", **kw)
