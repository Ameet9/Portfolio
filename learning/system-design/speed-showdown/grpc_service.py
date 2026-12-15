from __future__ import annotations

from concurrent import futures

import grpc

import orders_pb2 as pb
import orders_pb2_grpc as pb_grpc
from data import ORDERS


def to_message(o: dict) -> pb.OrderResponse:
    return pb.OrderResponse(id=o["id"], customer=o["customer"], status=o["status"], total_cents=o["total_cents"],
                            created_at=o["created_at"], items=[pb.LineItem(**i) for i in o["items"]])


class OrderService(pb_grpc.OrderServiceServicer):
    def GetOrder(self, request, context):
        o = ORDERS.get(request.id)
        if o is None:
            context.abort(grpc.StatusCode.NOT_FOUND, "order not found")
        return to_message(o)


def serve(port: int = 0, host: str = "127.0.0.1") -> tuple[grpc.Server, int]:
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=8))
    pb_grpc.add_OrderServiceServicer_to_server(OrderService(), server)
    bound = server.add_insecure_port(f"{host}:{port}")   # loopback only; no TLS (demo)
    server.start()
    return server, bound


if __name__ == "__main__":
    import sys
    srv, p = serve(int(sys.argv[1]) if len(sys.argv) > 1 else 50051)
    print(f"gRPC on {p}", flush=True)
    srv.wait_for_termination()
