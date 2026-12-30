import io

import pytest

from pyflask import App, HTTPError, Response, TestClient, json_response
import pyflask


def build():
    app = App()
    users = {1: {"id": 1, "name": "ada"}}

    @app.route("/")
    def index(req): return "hello"

    @app.route("/users/<int:uid>")
    def get_user(req, uid):
        if uid not in users:
            raise HTTPError(404, "no such user")
        return users[uid]

    @app.route("/users", methods=("POST",))
    def make_user(req):
        data = req.json()
        if not isinstance(data, dict) or "name" not in data:
            raise HTTPError(422, "name required")
        uid = max(users) + 1
        users[uid] = {"id": uid, "name": data["name"]}
        return users[uid], 201

    @app.route("/echo/<path:rest>")
    def echo(req, rest): return rest

    @app.route("/q")
    def q(req): return {"a": req.query.get("a"), "ua": req.headers.get("User-Agent")}

    @app.route("/boom")
    def boom(req): raise RuntimeError("secret internals: password=hunter2")

    return app, TestClient(app)


def test_basic_routes_and_types():
    app, c = build()
    assert c.get("/").text == "hello"
    r = c.get("/users/1")
    assert r.status == 200 and r.json() == {"id": 1, "name": "ada"}
    assert r.headers["Content-Type"] == "application/json"
    assert r.headers["Content-Length"] == str(len(r.body))


def test_int_converter_rejects_non_numbers_and_missing_user_404s():
    app, c = build()
    assert c.get("/users/abc").status == 404
    r = c.get("/users/99")
    assert r.status == 404 and r.json() == {"error": "no such user"}


def test_post_with_status_tuple_and_validation():
    app, c = build()
    r = c.post("/users", {"name": "bob"})
    assert r.status == 201 and r.json()["id"] == 2
    assert c.post("/users", {"nope": 1}).status == 422
    assert c.request("POST", "/users", body=b"{not json").status == 400


def test_405_lists_allowed_methods():
    app, c = build()
    r = c.request("DELETE", "/users")
    assert r.status == 405 and r.headers["Allow"] == "POST"


def test_head_mirrors_get_without_body():
    app, c = build()
    r = c.request("HEAD", "/")
    assert r.status == 200 and r.body == b"" and r.headers["Content-Length"] == "0"


def test_path_converter_and_query_and_headers():
    app, c = build()
    assert c.get("/echo/a/b/c").text == "a/b/c"
    r = c.get("/q?a=1&a=2", headers={"User-Agent": "tester"})
    assert r.json() == {"a": "2", "ua": "tester"}


def test_unhandled_exception_returns_500_without_leaking_details():
    app, c = build()
    r = c.get("/boom")
    assert r.status == 500 and "hunter2" not in r.text and "RuntimeError" not in r.text


def test_before_request_can_short_circuit():
    app, c = build()
    @app.before_request
    def auth(req):
        if req.path.startswith("/users") and "Authorization" not in req.headers:
            return json_response({"error": "unauthorized"}, 401)
    assert c.get("/users/1").status == 401
    assert c.get("/users/1", headers={"Authorization": "x"}).status == 200
    assert c.get("/").status == 200


def test_custom_error_handler_keeps_status():
    app, c = build()
    @app.errorhandler(404)
    def nf(e): return Response("custom missing")
    r = c.get("/nowhere")
    assert r.status == 404 and r.text == "custom missing"


def test_oversized_and_bad_content_length_refused():
    app, c = build()
    assert c.request("POST", "/users", body=b"x" * (pyflask.MAX_BODY + 1)).status == 413
    env_status = {}
    env = {"REQUEST_METHOD": "POST", "PATH_INFO": "/users", "QUERY_STRING": "",
           "wsgi.input": io.BytesIO(b""), "CONTENT_LENGTH": "abc"}
    app(env, lambda s, h: env_status.update(s=s))
    assert env_status["s"].startswith("400")


def test_header_injection_blocked():
    with pytest.raises(ValueError):
        Response("x", headers={"X-A": "ok\r\nSet-Cookie: pwn=1"})


def test_rule_validation():
    app = App()
    with pytest.raises(ValueError):
        app.route("no-slash")
    with pytest.raises(ValueError):
        app.route("/x/<float:y>")


def test_literal_regex_chars_in_rule_are_escaped():
    app = App()
    @app.route("/a.b")
    def f(req): return "dot"
    c = TestClient(app)
    assert c.get("/a.b").text == "dot" and c.get("/aXb").status == 404
