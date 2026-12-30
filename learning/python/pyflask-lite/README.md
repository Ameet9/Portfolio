# PyFlask-Lite: a WSGI micro framework from scratch

About 200 lines of stdlib Python that give you routing with typed URL parameters, a request/response model, `before_request` hooks, custom error handlers and a test client. Built to understand what Flask does for you, not to replace it.

```bash
python example.py         # real server (wsgiref) on 127.0.0.1:8000
python -m pytest -q       # 13 tests
```

## How it works (`pyflask.py`)
- **WSGI contract:** the server calls `app(environ, start_response)`; the app calls `start_response(status, headers)` and returns an iterable of bytes. `App.__call__` is exactly that.
- **Routing:** each rule like `/users/<int:uid>` is compiled to a regex with named groups. The literal parts are `re.escape`d first (a test shows `/a.b` does not match `/aXb`). Converters: `str`, `int`, `path`.
- **405 vs 404:** if the path matches but not the method, you get 405 with an `Allow` header; otherwise 404. `HEAD` is answered from `GET` routes with no body.
- **Views** return a string, dict/list (becomes JSON), a `Response`, or `(value, status)`.
- **Hooks:** `before_request` functions run first and can short-circuit with a response (used here for an auth check test).

## Safety decisions (and tests for each)
- Request bodies are capped (`MAX_BODY`, 1 MB) and a bad or negative `Content-Length` is a 400. Without the cap a client could make the server read unbounded input.
- Invalid JSON is a 400, not a 500.
- **Unhandled exceptions return a generic 500.** A test raises an error containing `password=hunter2` and checks neither the message nor the exception name reaches the client.
- Header values containing `\r` or `\n` are rejected, which blocks response splitting.
- Not a security product: no auth, sessions, CSRF protection or TLS.

## Verified
13 tests drive the app through a socket-free test client (routing, converters, 404/405/HEAD, JSON, hooks, error handlers, size limits, injection, rule validation). I also ran `example.py` as a real server and hit it with HTTP requests: a GET, a POST that returned 201, a 404 and a malformed-JSON 400 all behaved as expected. I did not load-test it. `wsgiref` is a single-threaded dev server; run a real WSGI server (gunicorn, waitress) for anything else.

## Interview answers
- **WSGI vs ASGI:** WSGI is synchronous, one call per request; ASGI adds async, WebSockets and long-lived connections.
- **What does Flask add?** Contexts (`request` as a thread-local proxy), blueprints, templating, sessions, extensions. Here the request is passed explicitly, which is simpler to test.
- **Why register routes in a list and not a dict?** Patterns need ordered matching and method sets per rule.
