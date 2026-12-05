from miniapp import MiniApp, auth_middleware, build_chain, logging_middleware, rate_limit_middleware

AUTH = {"Authorization": "Bearer secret"}


def make_app(*mws):
    app, calls = MiniApp(), []
    for mw in mws:
        app.use(mw)

    @app.route("GET", "/x")
    def x(req):
        calls.append(1)
        return {"status": 200, "body": "ok"}
    return app, calls


def test_no_middleware_routes_and_404s():
    app, _ = make_app()
    assert app.handle_request("GET", "/x")["status"] == 200
    assert app.handle_request("GET", "/missing")["status"] == 404


def test_middleware_runs_in_registration_order_and_unwinds_in_reverse():
    order = []

    def tag(name):
        def mw(req, nxt):
            order.append(f"{name}>")
            resp = nxt(req)
            order.append(f"<{name}")
            return resp
        return mw
    app, _ = make_app(tag("a"), tag("b"), tag("c"))
    app.handle_request("GET", "/x")
    assert order == ["a>", "b>", "c>", "<c", "<b", "<a"]


def test_loop_closures_bind_each_layer_correctly():
    seen = []
    mws = [(lambda n: lambda req, nxt: (seen.append(n), nxt(req))[1])(n) for n in range(3)]
    build_chain(mws, lambda req: {"status": 200})({})
    assert seen == [0, 1, 2]


def test_auth_rejection_never_reaches_handler():
    app, calls = make_app(auth_middleware())
    assert app.handle_request("GET", "/x")["status"] == 401
    assert app.handle_request("GET", "/x", {"Authorization": "Bearer wrong"})["status"] == 401
    assert calls == []
    assert app.handle_request("GET", "/x", AUTH)["status"] == 200
    assert calls == [1]


def test_rate_limit_blocks_sixth_request_then_recovers():
    t = [0.0]
    app, calls = make_app(rate_limit_middleware(5, 10, clock=lambda: t[0]))
    statuses = [app.handle_request("GET", "/x")["status"] for _ in range(6)]
    assert statuses == [200] * 5 + [429]
    assert len(calls) == 5
    t[0] = 10.0
    assert app.handle_request("GET", "/x")["status"] == 200


def test_rate_limit_is_per_ip():
    app, _ = make_app(rate_limit_middleware(1, 10, clock=lambda: 0.0))
    assert app.handle_request("GET", "/x", ip="a")["status"] == 200
    assert app.handle_request("GET", "/x", ip="b")["status"] == 200
    assert app.handle_request("GET", "/x", ip="a")["status"] == 429


def test_rate_limit_before_auth_blocks_without_auth_work():
    checked = []

    def spy_auth(req, nxt):
        checked.append(1)
        return nxt(req)
    app, _ = make_app(rate_limit_middleware(1, 10, clock=lambda: 0.0), spy_auth)
    app.handle_request("GET", "/x")
    app.handle_request("GET", "/x")
    assert checked == [1]   # 2nd request rejected before the "expensive" layer


def test_logging_sees_short_circuit_status():
    log = []
    app, _ = make_app(logging_middleware(log), auth_middleware())
    app.handle_request("GET", "/x")
    assert log == ["GET /x -> 401"]
