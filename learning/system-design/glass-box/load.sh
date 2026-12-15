#!/usr/bin/env bash
# Hit the flaky endpoint (~50% 5xx) plus normal traffic until the HighErrorRate alert fires.
BASE=${1:-http://localhost:8000}
for i in $(seq 1 600); do
  curl -s -o /dev/null "$BASE/flaky"
  curl -s -o /dev/null "$BASE/orders/$((i % 60))"
  sleep 0.1
done
