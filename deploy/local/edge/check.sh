#!/usr/bin/env bash
# Checks the running edge in front of the catalog (http://catalog.localhost:8800): request bodies
# reach the API up to its 32 MiB limit, past it the edge answers 413 with the CORS header, and the
# IAM hook never refuses a body itself. Needs the local stack up; writes nothing (every PUT is
# anonymous and ends in a 401).
set -euo pipefail
base=${CATALOG_EDGE_URL:-http://catalog.localhost:8800}
origin=${CHECK_ORIGIN:-http://backoffice.localhost:8800}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
head -c 1500000 /dev/zero | tr '\0' 'a' >"$tmp/1500k"
head -c 34000000 /dev/zero | tr '\0' 'a' >"$tmp/34m"

status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
expect() {
  [[ $2 == "$3" ]] || { echo "FAIL $1: got $2, want $3" >&2; exit 1; }
  echo "ok   $1: $2"
}

expect "a 1.5 MB body passes the hook and reaches the API (401, not 500)" \
  "$(status -X PUT -H 'Content-Type: application/json' --data-binary @"$tmp/1500k" "$base/v1/datasets/edge-check")" 401
expect "a 1.5 MB body reaches the engine API (401, not 500)" \
  "$(status -X POST -H 'Content-Type: application/json' --data-binary @"$tmp/1500k" "$base/orchestrator/flow-runs")" 401
headers=$(curl -s -i -o - -H "Origin: $origin" -X PUT -H 'Content-Type: application/json' --data-binary @"$tmp/34m" "$base/v1/datasets/edge-check")
expect "a 34 MB body is refused" "$(sed -n 's/^HTTP\/[0-9.]* \([0-9]*\).*/\1/p' <<<"$headers" | tail -n 1)" 413
grep -qi "^access-control-allow-origin: $origin" <<<"$headers" || { echo "FAIL the 413 carries no CORS header for $origin" >&2; exit 1; }
echo "ok   the 413 carries the CORS header for $origin"
