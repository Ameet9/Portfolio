"""REAL consumer for Redpanda/Kafka (kafka-python). NOT run in this repo's environment: no broker available.
Run two or three copies in separate terminals with the same group, then Ctrl+C one to see a rebalance.
usage: python consumer.py [group_id]"""
import json
import sys

from kafka import KafkaConsumer
from kafka.consumer.subscription_state import ConsumerRebalanceListener

group = sys.argv[1] if len(sys.argv) > 1 else "order-processors"


class Log(ConsumerRebalanceListener):
    def on_partitions_revoked(self, revoked):
        print(f"[{group}] REVOKED  {sorted(p.partition for p in revoked)}", flush=True)

    def on_partitions_assigned(self, assigned):
        print(f"[{group}] ASSIGNED {sorted(p.partition for p in assigned)}", flush=True)


consumer = KafkaConsumer(
    bootstrap_servers="localhost:9092",
    group_id=group,
    auto_offset_reset="earliest",
    enable_auto_commit=False,          # commit AFTER processing: a crash redelivers instead of losing messages
    value_deserializer=lambda v: json.loads(v.decode()),
)
consumer.subscribe(["orders"], listener=Log())
try:
    for msg in consumer:
        print(f"[{group}] partition {msg.partition} offset {msg.offset} key={msg.key.decode()} {msg.value}", flush=True)
        consumer.commit()              # per-message commit is slow but makes the redelivery behaviour easy to see
except KeyboardInterrupt:
    pass
finally:
    consumer.close()                   # leaves the group cleanly so the rebalance is immediate
