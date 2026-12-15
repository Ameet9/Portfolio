# Stream Groups: Kafka-style partitions and consumer groups

Two things live here, and only one of them has been run:

| | status |
|---|---|
| `model.py`, `demo.py`, `test_model.py`: an **in-process model** of partitioned logs and consumer groups | **runs, 24 tests pass** |
| `producer.py`, `consumer.py`, `docker-compose.yml`: real clients for Redpanda/Kafka | **written, never run** (no Docker or broker here; `kafka-python` not installed) |

So the live-rebalance experience from the brief (kill a consumer terminal and watch partitions move) still needs doing on your machine:
```bash
docker compose up -d
docker compose exec redpanda rpk topic create orders --partitions 3
pip install kafka-python
python consumer.py &  python consumer.py &        # watch ASSIGNED lines, then kill one and watch the other
python producer.py 200
python consumer.py analytics                       # a second group reads everything again (fan-out)
```
`consumer.py` commits after processing (`enable_auto_commit=False`) and prints `REVOKED` / `ASSIGNED` from a rebalance listener.

## What the model captures (and tests)
- **Partitioner is Kafka's real one.** `murmur2` is a port of Kafka's `Utils.murmur2`, and it reproduces the six test vectors from Kafka's own unit tests (e.g. `"21" -> -973932308`, `"abc" -> 479470107`), so key -> partition here matches a real producer's default behaviour. Same key, same partition, always.
- **Append-only log with per-partition offsets**; reading never deletes (retention is why a new group can replay and why a second group sees everything).
- **Consumer groups with generations.** Members join and leave; each change rebalances; assignors `range`, `roundrobin`, `sticky`; every partition is owned by exactly one member; surplus consumers sit idle (tested).
- **At-least-once**: offsets are committed explicitly; a consumer that fetched records and crashed before committing causes the new owner to resume from the *committed* offset, so those records are redelivered (tested).
- **Zombie fencing**: a commit from a stale generation or a removed member raises `CommitFailed`.
- **Per-key ordering survives a rebalance** (300 records, 7 keys, consumer removed mid-stream: each key's values are still in order, none lost or duplicated by offset).
- **Fan-out vs load-balancing**: two groups each read all 90 records; inside one group the partitions are split. **Lag** per partition and `earliest` / `latest` start for new groups.

## What `python demo.py` shows
200 orders over 10 keys land on partitions with sizes `[23, 39, 138]`: **key skew makes a hot partition** and more consumers can't help it, since one partition has one consumer. Two consumers get `A:[0,1]`, `B:[2]`; B crashes after fetching 5 uncommitted records; the rebalance gives A everything and A re-reads those 5.

Rebalance cost for 6 partitions, A/B/C then B leaves:
| assignor | moved | partitions that stop consuming |
|---|---|---|
| range (eager) | 2 | 6 (all) |
| roundrobin (eager) | 4 | 6 (all) |
| sticky (cooperative) | 2 | 2 |

That is the eager vs cooperative distinction: eager rebalancing revokes everything first (stop-the-world); cooperative only pauses the partitions that change hands.

## Not modelled
Brokers, replication, leaders, ISR, `acks`, heartbeats and session timeouts (a crash is just `leave()`), partition-count changes, transactions, compaction, log retention limits, batching, and real network behaviour. The model teaches the semantics; it says nothing about Kafka's performance or failure modes.

## Kafka vs RabbitMQ (the contrast the brief asks for)
Kafka: pull-based, messages retained and replayable, ordering per partition, parallelism = partition count, many independent groups. RabbitMQ: push-based, a message is gone once acked, rich routing and per-message ack/retry/DLQ, ordering is weaker once there are several consumers. Choose Kafka for high-throughput event streams and replay; RabbitMQ for task queues and complex routing.
