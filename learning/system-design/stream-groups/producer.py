"""REAL producer for Redpanda/Kafka (kafka-python). NOT run in this repo's environment: no broker available.
usage: python producer.py [count]"""
import json
import random
import sys
import time

from kafka import KafkaProducer

producer = KafkaProducer(
    bootstrap_servers="localhost:9092",
    key_serializer=lambda k: k.encode(),
    value_serializer=lambda v: json.dumps(v).encode(),
    acks="all",                       # wait for the broker to persist before counting a send as done
)
for i in range(int(sys.argv[1]) if len(sys.argv) > 1 else 200):
    user = f"user-{random.randint(1, 10)}"
    md = producer.send("orders", key=user, value={"order_id": i, "user": user}).get(timeout=10)
    print(f"sent order {i} key={user} -> partition {md.partition} offset {md.offset}")
    time.sleep(0.05)
producer.flush()
