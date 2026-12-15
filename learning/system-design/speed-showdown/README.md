# Speed Showdown: REST/JSON vs gRPC/protobuf

The same "order lookup" (10 hard-coded orders, shared `data.py`) served two ways, then benchmarked with both servers running as real processes on loopback.

```bash
pip install -r requirements.txt
python -m grpc_tools.protoc -I. --python_out=. --grpc_python_out=. orders.proto   # regenerate stubs (already committed)
pytest
python benchmark.py -n 1000
```

## Result (1000 sequential calls each, one connection, warmed up, one run on a Windows laptop)
| | avg | p50 | p95 |
|---|---|---|---|
| REST/JSON, HTTP/1.1 (FastAPI + uvicorn, httpx) | 2.63 ms | 2.51 | 3.85 |
| gRPC/protobuf, HTTP/2 (grpcio) | 1.38 ms | 1.20 | 2.32 |

Payload for order 3: **JSON 254 B vs protobuf 99 B (61% smaller)**.

## Read this before quoting the numbers
- Sizes are **bodies only**. HTTP headers (REST sends ~100+ B per response; gRPC compresses repeated headers with HPACK after the first call) are not counted, so real wire savings differ.
- This is latency on loopback with one client and sequential calls. It does **not** measure HTTP/2 multiplexing, which pays off under concurrent calls on one connection; nor streaming, nor network latency, where payload size matters more.
- Part of the gap is implementation, not protocol: FastAPI validates and serialises JSON in Python, and httpx is slower than a raw client. A different pair of frameworks would move both numbers. Treat it as "gRPC is roughly 2x faster here", not a law.
- Servers listen on 127.0.0.1 without TLS or auth; this is a lab, not a deployable service.

## What the tests pin down
Identical content from both protocols for all 10 orders; 404 vs `NOT_FOUND` for missing ids; 422 for a non-integer id; protobuf smaller than minified JSON for every order; and **backward compatibility**: bytes carrying an unknown new field still parse with the old schema, which is the reason field numbers must never be reused or renumbered.

## Verdict
Use gRPC for internal service-to-service calls (schema contract, generated clients, streaming, HTTP/2). Keep REST/JSON for public or browser-facing APIs (curl-able, universal tooling; gRPC in browsers needs grpc-web). The schema is the real win: a breaking change is caught when stubs regenerate, not in production.
