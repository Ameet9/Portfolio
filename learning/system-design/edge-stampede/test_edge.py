import asyncio
import re
import tempfile
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from edge import Nginx, Origin, find_nginx, render
from origin import app, hits


def conf(**kw):
    base = dict(port=8080, origin="127.0.0.1:9000", ttl=10, lock=False, stale=False, cache_dir="/c", pidlog="/l")
    return render(**{**base, **kw})


def test_template_has_no_unfilled_placeholders():
    assert not re.search(r"@[A-Z_]+@", conf(lock=True, stale=True))


def test_lock_flag_toggles_cache_lock_directives():
    assert "proxy_cache_lock on;" in conf(lock=True) and "proxy_cache_lock_timeout 5s;" in conf(lock=True)
    assert "proxy_cache_lock off;" in conf(lock=False) and "lock_timeout" not in conf(lock=False)


def test_stale_flag_toggles_use_stale():
    assert "proxy_cache_use_stale error timeout updating" in conf(stale=True)
    assert "proxy_cache_use_stale error" not in conf(stale=False)


def test_config_exposes_cache_status_and_ttl_and_keys_on_uri():
    c = conf(ttl=10)
    assert "add_header X-Cache-Status $upstream_cache_status always;" in c
    assert "proxy_cache_valid 200 10s;" in c and "proxy_cache_key" in c and "$request_uri" in c


def test_committed_docker_conf_matches_the_brief():
    c = Path("docker/nginx.conf").read_text()
    assert "proxy_cache_lock on;" in c and "proxy_cache_valid 200 10s;" in c and "proxy_pass http://api:8000;" in c
    assert not re.search(r"@[A-Z_]+@", c)


def test_origin_counts_hits_and_validates(monkeypatch):
    import origin
    monkeypatch.setattr(origin, "DELAY_S", 0)
    c = TestClient(app)
    c.post("/_reset")
    assert c.get("/product/5").json()["id"] == 5
    c.get("/product/5")
    assert c.get("/_stats").json()["product"] == 2
    assert c.get("/product/0").status_code == 422 and c.get("/product/abc").status_code == 422


@pytest.mark.skipif(find_nginx() is None, reason="nginx not installed (set NGINX_BIN)")
def test_integration_lock_collapses_stampede_to_one_origin_hit():
    import experiment
    experiment.N, experiment.TTL, experiment.ORIGIN_DELAY = 20, 2, 1.0
    unprotected = asyncio.run(experiment.stampede(lock=False, stale=False))
    protected = asyncio.run(experiment.stampede(lock=True, stale=False))
    assert unprotected["warm"] == ("MISS", "HIT")
    assert unprotected["origin_hits"] > 5
    assert protected["origin_hits"] == 1
