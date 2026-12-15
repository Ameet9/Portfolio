import glob

import yaml
from fastapi.testclient import TestClient

from app import create_app
from rollout_sim import Rollout, pdb_allows_eviction, simulate


def load(path):
    with open(path) as f:
        return yaml.safe_load(f)


# --- app ---
class Clock:
    t = 0.0

    def __call__(self):
        return self.t


def test_liveness_ok_immediately_readiness_only_after_warmup():
    clk = Clock()
    c = TestClient(create_app(clock=clk, delay_s=5, version="v9"))
    assert c.get("/healthz").status_code == 200
    assert c.get("/ready").status_code == 503
    assert c.get("/version").status_code == 503
    clk.t = 5.0
    assert c.get("/ready").status_code == 200
    assert c.get("/version").json() == {"version": "v9"}


# --- manifests ---
def test_deployment_matches_the_plan():
    d = load("k8s/deployment.yaml")
    spec = d["spec"]
    ru = spec["strategy"]["rollingUpdate"]
    assert spec["replicas"] == 4 and (ru["maxUnavailable"], ru["maxSurge"]) == (1, 1)
    c = spec["template"]["spec"]["containers"][0]
    assert c["readinessProbe"]["httpGet"]["path"] == "/ready"
    assert c["livenessProbe"]["httpGet"]["path"] == "/healthz"
    assert not c["image"].endswith(":latest")
    assert c["securityContext"]["runAsNonRoot"] is True


def test_readiness_probe_waits_long_enough_for_startup():
    c = load("k8s/deployment.yaml")["spec"]["template"]["spec"]["containers"][0]
    startup = float(next(e["value"] for e in c["env"] if e["name"] == "STARTUP_DELAY_S"))
    # readiness may fail during warm-up without harm; liveness must NOT kill a slow start
    lp = c["livenessProbe"]
    assert lp["initialDelaySeconds"] + lp["periodSeconds"] * (lp["failureThreshold"] - 1) > startup


def test_pdb_and_service_selectors_match_deployment():
    d, pdb, svc = load("k8s/deployment.yaml"), load("k8s/pdb.yaml"), load("k8s/service.yaml")
    labels = d["spec"]["template"]["metadata"]["labels"]
    assert pdb["spec"]["minAvailable"] == 3
    assert pdb["spec"]["selector"]["matchLabels"] == labels == svc["spec"]["selector"] == d["spec"]["selector"]["matchLabels"]


def test_broken_variant_really_has_no_readiness_probe():
    d = load("k8s/deployment-broken-v2.yaml")
    assert "readinessProbe" not in d["spec"]["template"]["spec"]["containers"][0]
    assert "readinessProbe" in load("k8s/deployment-v2.yaml")["spec"]["template"]["spec"]["containers"][0]


def test_all_manifests_parse():
    assert len(glob.glob("k8s/*.yaml")) == 5
    for p in glob.glob("k8s/*.yaml"):
        assert load(p)["kind"]


# --- rollout model ---
def test_with_probe_zero_failures_and_availability_floor_held():
    r = simulate(probe=True)
    assert r.failed == 0
    assert r.min_ready_seen >= 4 - 1               # replicas - maxUnavailable
    assert r.max_pods_seen <= 4 + 1                # replicas + maxSurge
    assert all(p.version == "v2" for p in r.pods)


def test_without_probe_requests_fail_during_rollout():
    r = simulate(probe=False)
    assert r.failed > 0
    assert r.served.get("v2", 0) > 0               # it does eventually finish


def test_rollout_completes_with_all_pods_new():
    r = simulate(probe=True)
    assert len(r.pods) == 4 and all(p.version == "v2" for p in r.pods)


def test_surge_and_unavailable_knobs_change_speed_and_floor():
    def ticks_to_finish(**kw):
        r = Rollout(**kw); r.start("v1"); r.run(3); r.deploy("v2")
        for i in range(200):
            r.tick()
            if all(p.version == "v2" for p in r.pods) and len(r.pods) == r.replicas:
                return i, r
        raise AssertionError("never finished")
    slow, rs = ticks_to_finish(max_surge=1, max_unavailable=1)
    fast, rf = ticks_to_finish(max_surge=2, max_unavailable=2)
    assert fast <= slow
    assert rf.min_ready_seen <= rs.min_ready_seen   # looser unavailable budget = lower worst-case capacity


def test_pdb_blocks_eviction_below_min_available():
    assert pdb_allows_eviction(ready=4, min_available=3)
    assert not pdb_allows_eviction(ready=3, min_available=3)
