from miniapp import MiniApp, auth_middleware, logging_middleware, rate_limit_middleware

app = MiniApp()
app.use(logging_middleware())          # outermost: sees every outcome
app.use(rate_limit_middleware(limit=5))  # cheap check before anything expensive
app.use(auth_middleware())


@app.route("GET", "/hello")
def hello(req):
    print("   [handler ran]")
    return {"status": 200, "body": "hello"}


print("no auth:      ", app.handle_request("GET", "/hello", ip="1.1.1.1"))
print("with auth:    ", app.handle_request("GET", "/hello", {"Authorization": "Bearer secret"}, ip="2.2.2.2"))
print("unknown route:", app.handle_request("GET", "/nope", {"Authorization": "Bearer secret"}, ip="2.2.2.2"))
for i in range(6):
    r = app.handle_request("GET", "/hello", {"Authorization": "Bearer secret"}, ip="3.3.3.3")
print("6th request from one IP:", r)
