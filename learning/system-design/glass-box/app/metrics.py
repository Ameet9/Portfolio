"""Hand-rolled Prometheus metrics middleware (Counter + Histogram) for FastAPI."""
import time

from prometheus_client import CollectorRegistry, Counter, Gauge, Histogram
from starlette.requests import Request

BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5)


class Metrics:
    def __init__(self, registry: CollectorRegistry) -> None:
        self.requests = Counter("http_requests_total", "Total HTTP requests", ["method", "route", "status"], registry=registry)
        self.latency = Histogram("http_request_duration_seconds", "Request latency", ["method", "route"], buckets=BUCKETS, registry=registry)
        self.in_flight = Gauge("http_requests_in_flight", "Requests currently being handled", registry=registry)

    async def middleware(self, request: Request, call_next):
        if request.url.path == "/metrics":
            return await call_next(request)
        start = time.perf_counter()
        self.in_flight.inc()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            return response
        finally:
            self.in_flight.dec()
            # Use the route *template* (/orders/{order_id}), never the raw path: raw ids explode label cardinality.
            route = request.scope.get("route")
            path = getattr(route, "path", "unmatched")
            self.requests.labels(request.method, path, str(status)).inc()
            self.latency.labels(request.method, path).observe(time.perf_counter() - start)
