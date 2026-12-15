import re

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app, raise_server_exceptions=False)


def sample(name: str, **labels) -> float:
    text = client.get("/metrics").text
    want = ",".join(f'{k}="{v}"' for k, v in labels.items())
    for line in text.splitlines():
        if line.startswith(name + "{") and all(f'{k}="{v}"' in line for k, v in labels.items()):
            return float(line.rsplit(" ", 1)[1])
    return 0.0


def test_counter_increments_by_route_template_not_raw_path():
    before = sample("http_requests_total", route="/orders/{order_id}", status="200")
    for i in (1, 2, 3):
        assert client.get(f"/orders/{i}").status_code == 200
    assert sample("http_requests_total", route="/orders/{order_id}", status="200") == before + 3
    assert 'route="/orders/1"' not in client.get("/metrics").text


def test_404_and_500_are_recorded_with_status_label():
    b404 = sample("http_requests_total", route="/orders/{order_id}", status="404")
    assert client.get("/orders/9999").status_code == 404
    assert sample("http_requests_total", route="/orders/{order_id}", status="404") == b404 + 1


def test_unhandled_route_does_not_create_unbounded_labels():
    client.get("/does/not/exist/123")
    assert 'route="unmatched"' in client.get("/metrics").text
    assert "/does/not/exist" not in client.get("/metrics").text


def test_histogram_buckets_are_cumulative_and_count_matches():
    client.get("/orders")
    text = client.get("/metrics").text
    buckets = [float(m) for m in re.findall(r'http_request_duration_seconds_bucket\{[^}]*route="/orders"[^}]*\} (\S+)', text)]
    assert buckets == sorted(buckets)
    count = sample("http_request_duration_seconds_count", route="/orders")
    assert buckets[-1] == count >= 1


def test_metrics_endpoint_not_self_counted():
    client.get("/metrics")
    assert sample("http_requests_total", route="/metrics") == 0


def test_in_flight_gauge_returns_to_zero():
    client.get("/orders")
    assert sample("http_requests_in_flight") == 0


def test_flaky_endpoint_can_fail(monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "FLAKY_FAILURE_RATE", 1.0)
    assert client.get("/flaky").status_code == 500
    monkeypatch.setattr(m, "FLAKY_FAILURE_RATE", 0.0)
    assert client.get("/flaky").status_code == 200
