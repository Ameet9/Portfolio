import threading

import pytest
from fastapi.testclient import TestClient

from app import create_app, worker_id_from_hostname
from snowid import (DEFAULT_EPOCH_MS, MAX_SEQUENCE, MAX_TIMESTAMP, MAX_WORKER, ClockMovedBackwards, EpochExhausted,
                    SnowflakeGenerator, capacity, decode)


class FakeClock:
    def __init__(self, t): self.t = t; self.sleeps = []
    def __call__(self): return self.t
    def sleep(self, s): self.sleeps.append(s); self.t += max(1, round(s * 1000))     # sleeping advances time


def gen(worker=1, t=DEFAULT_EPOCH_MS + 1000, **kw):
    c = FakeClock(t)
    return SnowflakeGenerator(worker, clock=c, sleep=c.sleep, **kw), c


def test_bit_layout_adds_up_and_fits_in_a_signed_64_bit_integer():
    assert 1 + 41 + 10 + 12 == 64
    g, c = gen(worker=5)
    i = g.next_id()
    assert i.bit_length() <= 63 and i >= 0
    assert (i >> 22) == 1000 and ((i >> 12) & 1023) == 5 and (i & 4095) == 0


def test_decode_round_trips_timestamp_worker_and_sequence():
    g, c = gen(worker=731)
    ids = [g.next_id() for _ in range(3)]
    d = g.decode(ids[2])
    assert (d.timestamp_ms, d.worker_id, d.sequence) == (c.t, 731, 2)


def test_same_millisecond_increments_the_sequence_and_a_new_millisecond_resets_it():
    g, c = gen()
    a, b = g.next_id(), g.next_id()
    assert (b & 4095) == (a & 4095) + 1
    c.t += 1
    assert g.next_id() & 4095 == 0


def test_sequence_overflow_waits_for_the_next_millisecond_and_never_duplicates():
    g, c = gen()
    ids = [g.next_id() for _ in range(MAX_SEQUENCE + 1 + 10)]      # 4106 ids "within" one frozen millisecond
    assert len(set(ids)) == len(ids) and g.waits >= 1
    assert ids == sorted(ids)
    assert decode(ids[-1]).timestamp_ms == decode(ids[0]).timestamp_ms + 1


def test_small_clock_step_backwards_is_waited_out_large_one_raises():
    g, c = gen(max_backward_wait_ms=5)
    first = g.next_id()
    c.t -= 3                                                        # NTP stepped us back 3 ms
    second = g.next_id()
    assert second > first and g.waits == 1
    c.t -= 500
    with pytest.raises(ClockMovedBackwards):
        g.next_id()
    c.t += 500
    assert g.next_id() > second                                     # recovers once time catches up


def test_clock_that_stays_behind_after_waiting_raises():
    g, c = gen()
    g.next_id()
    c.t -= 3
    g.sleep = lambda s: None                                        # waiting does not help
    with pytest.raises(ClockMovedBackwards):
        g.next_id()


@pytest.mark.parametrize("bad", [-1, MAX_WORKER + 1, 1.5, "3", True, None])
def test_worker_id_validation(bad):
    with pytest.raises(ValueError):
        SnowflakeGenerator(bad)


def test_epoch_in_the_future_and_exhaustion():
    with pytest.raises(ValueError):
        SnowflakeGenerator(1, epoch_ms=2**60)
    c = FakeClock(DEFAULT_EPOCH_MS + 10)
    g = SnowflakeGenerator(1, clock=c, sleep=c.sleep)
    c.t = DEFAULT_EPOCH_MS + MAX_TIMESTAMP + 1
    with pytest.raises(EpochExhausted):
        g.next_id()


def test_ids_from_different_workers_never_collide_even_in_the_same_millisecond():
    c = FakeClock(DEFAULT_EPOCH_MS + 7)
    gens = [SnowflakeGenerator(w, clock=c, sleep=c.sleep) for w in range(8)]
    ids = [g.next_id() for _ in range(300) for g in gens]
    assert len(set(ids)) == len(ids)


def test_real_threads_and_real_clock_no_duplicates_and_per_worker_monotonic():
    gens = [SnowflakeGenerator(w) for w in range(6)]
    out: list[list[int]] = [[] for _ in gens]
    def run(k):
        for _ in range(20_000): out[k].append(gens[k].next_id())
    ts = [threading.Thread(target=run, args=(k,)) for k in range(len(gens))]
    [t.start() for t in ts]; [t.join() for t in ts]
    flat = [i for l in out for i in l]
    assert len(set(flat)) == len(flat) == 120_000
    assert all(l == sorted(l) and len(set(l)) == len(l) for l in out)
    assert sum(g.waits for g in gens) >= 0


def test_two_threads_sharing_ONE_generator_stay_unique():
    g = SnowflakeGenerator(3)
    out = []
    def run(): out.extend(g.next_id() for _ in range(30_000))
    ts = [threading.Thread(target=run) for _ in range(4)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert len(set(out)) == 120_000


def test_capacity_math():
    c = capacity()
    assert c["ids_per_ms_per_worker"] == 4096 and c["ids_per_second_per_worker"] == 4_096_000
    assert c["workers"] == 1024 and c["ids_per_second_system"] == 4_194_304_000
    assert 69.6 < c["years_until_exhausted"] < 69.8 and c["total_bits"] == 64


def test_decode_validation():
    for bad in (-1, 1 << 63, "5", 1.0, True):
        with pytest.raises(ValueError):
            decode(bad)


def test_worker_id_from_statefulset_hostname():
    assert worker_id_from_hostname("snowid-7") == 7 and worker_id_from_hostname("my-svc-12") == 12
    for bad in ("snowid", "snowid-x", "-3", ""):
        with pytest.raises(ValueError):
            worker_id_from_hostname(bad)


TOKEN = "snowid-token-0123456"
H = {"Authorization": f"Bearer {TOKEN}"}


def test_http_returns_string_ids_that_survive_javascript_and_decode():
    g, c = gen(worker=9, t=DEFAULT_EPOCH_MS + 40 * 86_400_000)      # 40 days after the epoch: ids are now larger than 2**53
    cl = TestClient(create_app(g, TOKEN))
    cl.post("/next-id", headers=H)
    r = cl.post("/next-id", headers=H).json()                          # second id in the same ms: sequence 1, so the low bit is set
    assert isinstance(r["id"], str) and int(r["id"]) > 2**53           # a JS number would round this
    assert int(float(r["id"])) != int(r["id"])                         # proof: round-tripping through a JS-style double corrupts it
    d = cl.get(f"/decode/{r['id']}", headers=H).json()
    assert d == {"timestamp_ms": c.t, "worker_id": 9, "sequence": 1}


def test_http_auth_and_validation():
    cl = TestClient(create_app(SnowflakeGenerator(1), TOKEN))
    assert cl.post("/next-id").status_code == 401 and cl.get("/decode/5").status_code == 401
    assert cl.get("/decode/abc", headers=H).status_code == 422
    assert cl.get("/decode/99999999999999999999", headers=H).status_code == 422
    assert cl.get("/decode/" + str(1 << 63), headers=H).status_code == 422
    with pytest.raises(ValueError):
        create_app(SnowflakeGenerator(1), "short")
