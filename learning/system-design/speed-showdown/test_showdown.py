import grpc
import pytest
from fastapi.testclient import TestClient

import orders_pb2 as pb
import orders_pb2_grpc as pb_grpc
from data import ORDERS
from grpc_service import serve, to_message
from rest_service import app


@pytest.fixture(scope="module")
def stub():
    server, port = serve(0)
    with grpc.insecure_channel(f"127.0.0.1:{port}") as ch:
        yield pb_grpc.OrderServiceStub(ch)
    server.stop(0)


def test_both_protocols_return_identical_content(stub):
    rest = TestClient(app)
    for i in ORDERS:
        j = rest.get(f"/orders/{i}").json()
        m = stub.GetOrder(pb.OrderRequest(id=i))
        assert j["customer"] == m.customer and j["status"] == m.status and j["total_cents"] == m.total_cents
        assert j["created_at"] == m.created_at
        assert [(x["sku"], x["qty"], x["price_cents"]) for x in j["items"]] == [(x.sku, x.qty, x.price_cents) for x in m.items]


def test_totals_are_consistent():
    for o in ORDERS.values():
        assert o["total_cents"] == sum(x["qty"] * x["price_cents"] for x in o["items"])


def test_not_found_maps_to_404_and_NOT_FOUND(stub):
    assert TestClient(app).get("/orders/999").status_code == 404
    with pytest.raises(grpc.RpcError) as e:
        stub.GetOrder(pb.OrderRequest(id=999))
    assert e.value.code() == grpc.StatusCode.NOT_FOUND


def test_rest_rejects_non_integer_id():
    assert TestClient(app).get("/orders/abc").status_code == 422


def test_protobuf_payload_is_smaller_than_json():
    import json
    for o in ORDERS.values():
        assert len(to_message(o).SerializeToString()) < len(json.dumps(o, separators=(",", ":")))


def test_schema_evolution_old_reader_ignores_new_field():
    """Backward compat: bytes with an unknown extra field still parse (field numbers are the contract)."""
    wire = to_message(ORDERS[1]).SerializeToString() + b"\xa2\x06\x03new"   # unknown field 100, length-delimited
    parsed = pb.OrderResponse.FromString(wire)
    assert parsed.customer == ORDERS[1]["customer"]
