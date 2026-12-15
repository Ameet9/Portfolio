#!/usr/bin/env bash
# Run while you `kubectl apply` a new version. Prints per-version counts and failures.
# usage: ./hammer.sh http://$(minikube service web --url | sed 's#http://##') 300
URL="${1:?base url}"; N="${2:-300}"; ok=0; fail=0; declare -A seen
for _ in $(seq "$N"); do
  out=$(curl -s -m 2 -o - -w ' %{http_code}' "$URL/version") || out=" 000"
  code="${out##* }"
  if [ "$code" = 200 ]; then ok=$((ok+1)); v=$(echo "$out" | sed -n 's/.*"version":"\([^"]*\)".*/\1/p'); seen[$v]=$((${seen[$v]:-0}+1)); else fail=$((fail+1)); fi
  sleep 0.2
done
echo "ok=$ok failed=$fail"; for k in "${!seen[@]}"; do echo "  $k: ${seen[$k]}"; done
