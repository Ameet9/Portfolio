"""A MODEL of the Deployment controller + Service, not Kubernetes itself.

It encodes the documented rules so you can see why readiness probes matter without a cluster:
  * new pods created while total pods <= replicas + maxSurge
  * old pods removed only while ready pods stay >= replicas - maxUnavailable
  * the Service routes only to pods whose readiness probe passes (or ALL running pods if there is none)
  * a pod running the app but still warming up answers 503
One tick = one second; `rps` requests per tick are spread round-robin over routable pods.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Pod:
    version: str
    age: int = 0
    startup_s: int = 5

    @property
    def app_ready(self) -> bool:            # what the app would actually answer 200 for
        return self.age >= self.startup_s


@dataclass
class Rollout:
    replicas: int = 4
    max_surge: int = 1
    max_unavailable: int = 1
    startup_s: int = 5
    probe: bool = True                       # False = no readinessProbe
    rps: int = 5
    pods: list = field(default_factory=list)
    served: dict = field(default_factory=dict)
    failed: int = 0
    min_ready_seen: int = 99
    max_pods_seen: int = 0

    def routable(self, p: Pod) -> bool:
        if not self.probe:
            return True                      # Service sends traffic as soon as the container exists
        return p.app_ready                   # probe passes once the app answers /ready with 200

    def ready_pods(self) -> list:
        return [p for p in self.pods if p.app_ready and self.routable(p)]

    def start(self, version: str) -> None:
        self.pods = [Pod(version, age=999, startup_s=self.startup_s) for _ in range(self.replicas)]
        self.target = version

    def deploy(self, version: str) -> None:
        self.target = version

    def tick(self) -> None:
        old = [p for p in self.pods if p.version != self.target]
        new = [p for p in self.pods if p.version == self.target]
        # scale up the new set within the surge budget
        room = self.replicas + self.max_surge - len(self.pods)
        for _ in range(max(0, min(room, self.replicas - len(new)))):
            self.pods.append(Pod(self.target, startup_s=self.startup_s))
        # scale down the old set, but never below the availability floor
        ready = self.ready_pods()
        spare = len(ready) - (self.replicas - self.max_unavailable)
        old_sorted = [p for p in old if p not in ready] + [p for p in old if p in ready]
        removable = [p for p in old_sorted if p not in ready]            # unready pods serve nothing: free to go
        removable += [p for p in old_sorted if p in ready][: max(0, spare)]
        for p in removable:
            self.pods.remove(p)
        # traffic
        targets = [p for p in self.pods if self.routable(p)]
        for i in range(self.rps):
            if not targets:
                self.failed += 1
                continue
            pod = targets[i % len(targets)]
            if pod.app_ready:
                self.served[pod.version] = self.served.get(pod.version, 0) + 1
            else:
                self.failed += 1             # routed to a warming-up pod
        for p in self.pods:
            p.age += 1
        self.min_ready_seen = min(self.min_ready_seen, len(self.ready_pods()))
        self.max_pods_seen = max(self.max_pods_seen, len(self.pods))

    def run(self, ticks: int = 60) -> "Rollout":
        for _ in range(ticks):
            self.tick()
        return self


def pdb_allows_eviction(ready: int, min_available: int) -> bool:
    """A voluntary eviction (node drain) is allowed only if ready-1 still meets minAvailable."""
    return ready - 1 >= min_available


def simulate(probe: bool, **kw) -> Rollout:
    r = Rollout(probe=probe, **kw)
    r.start("v1")
    r.run(5)
    r.deploy("v2")
    return r.run(60)


if __name__ == "__main__":
    for label, probe in (("with readiness probe", True), ("NO readiness probe", False)):
        r = simulate(probe)
        total = sum(r.served.values()) + r.failed
        print(f"{label:<22} served={r.served} failed={r.failed}/{total} "
              f"min ready={r.min_ready_seen} max pods={r.max_pods_seen}")
