#!/usr/bin/env bash
# Checks the running edge in front of the catalog (http://catalog.localhost:8800): request bodies
# reach the API up to its 32 MiB limit, past it the edge answers 413 with the CORS header, and the
# IAM hook never refuses a body itself. Needs the local stack up; writes nothing (every PUT is
# anonymous and ends in a 401). The routes to geo-api and MinIO answer 502 until the catalog stack is up.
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

# The public routes to the catalog's geo-api and MinIO (no IAM hook). Until the catalog stack is up
# they answer 502, which still proves the route exists; the edge's own 404 says it does not.
body() { curl -s "$@"; }
routed() {
  local out
  out=$(body -o - -w '\n%{http_code}' "$@")
  if grep -q 'Not routed at the catalog edge' <<<"$out"; then
    echo "unrouted"
  else
    tail -n 1 <<<"$out"
  fi
}
not_unrouted() {
  [[ $2 != unrouted ]] || { echo "FAIL $1: the edge does not route it" >&2; exit 1; }
  echo "ok   $1: $2"
}

not_unrouted "tiles are routed to geo-api" "$(routed "$base/tiles/layer/0/0/0.pbf")"
not_unrouted "the served bucket is routed to MinIO" "$(routed "$base/opendatahub-served/netex/")"
not_unrouted "scratch objects are routed to MinIO" "$(routed "$base/catalog-internal/scratch/x")"
not_unrouted "snapshots are routed to MinIO" "$(routed "$base/catalog-internal/snapshots/x")"
for prefix in tiles opendatahub-served; do
  for method in PUT POST DELETE; do
    expect "$method on /$prefix/ is refused" "$(status -X "$method" "$base/$prefix/x")" 403
  done
done
for path in /catalog-internal/scratch/x /tiles/x /opendatahub-served/x; do
  bearer=$(status -H 'Authorization: Bearer nope' "$base$path")
  [[ $bearer != 401 ]] || { echo "FAIL the IAM hook runs on $path (401)" >&2; exit 1; }
  echo "ok   the IAM hook does not run on $path: $bearer"
done

for path in /catalog-internal /catalog-internal/ /catalog-internal/reports/x /catalog-internal/scratch /catalog-internal/snapshots; do
  expect "$path is not routed" "$(routed "$base$path")" unrouted
done
for method in PUT POST DELETE; do
  expect "$method on scratch is refused" "$(status -X "$method" "$base/catalog-internal/scratch/x")" 403
  expect "$method on snapshots is refused" "$(status -X "$method" "$base/catalog-internal/snapshots/x")" 403
done
