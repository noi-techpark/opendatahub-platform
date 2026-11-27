#!/usr/bin/env bash
# Checks the running edge in front of the catalog (http://catalog.localhost:8800): request bodies
# reach the API up to its 32 MiB limit, past it the edge answers 413 with the CORS header, and the
# IAM hook never refuses a body itself. Needs the local stack up; writes nothing (every PUT is
# anonymous and ends in a 401). The routes to geo-api, transit-graph and MinIO answer 502 until the catalog stack is up.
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
not_unrouted "transit graph reads are routed to transit-graph" "$(routed "$base/transit-graph/edge-check.gtfs")"
for path in /transit-graph/ingest /transit-graph/ingest/edge-check.gtfs; do
  expect "$path is not routed" "$(routed "$base$path")" unrouted
  expect "OPTIONS on $path is not routed" "$(routed -X OPTIONS "$base$path")" unrouted
done
# The service answers CORS itself: a preflight passes the edge (502 until the catalog stack is up,
# never the edge's 403), and the edge adds no Access-Control-Allow-Origin of its own.
preflight=$(status -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: GET' "$base/transit-graph/edge-check.gtfs")
[[ $preflight != 403 ]] || { echo "FAIL the edge refuses the transit graph's preflight" >&2; exit 1; }
echo "ok   a transit graph preflight passes the edge: $preflight"
allow=$(curl -s -o /dev/null -D - -H "Origin: $origin" "$base/transit-graph/edge-check.gtfs" | grep -ci '^access-control-allow-origin:' || true)
[[ $allow -le 1 ]] || { echo "FAIL the transit graph answer carries Access-Control-Allow-Origin $allow times" >&2; exit 1; }
echo "ok   the transit graph answer carries Access-Control-Allow-Origin at most once: $allow"
# The path reaches the service as the client encoded it (an id holds %2F and %3A) and the query
# arrives once. Needs the loaded graph, so it is skipped while the service has no such distribution.
tg="$base/transit-graph"
if [[ $(status "$tg/sta-public-transport.netex/route") == 200 ]]; then
  route_id=$(curl -s "$tg/sta-public-transport.netex/route?limit=1" | python3 -c 'import json,sys,urllib.parse; print(urllib.parse.quote(json.load(sys.stdin)["items"][0]["_id"], safe=""))')
  [[ $route_id == *%2F* ]] && expect "an id with an encoded slash is not decoded on its way to the service ($route_id)" \
    "$(status "$tg/sta-public-transport.netex/route/$route_id")" 200
else
  echo "skip an encoded id: the graph holds no sta-public-transport.netex"
fi
if [[ $(status "$tg/sta-public-transport.gtfs-static/stops") == 200 ]]; then
  items=$(curl -s "$tg/sta-public-transport.gtfs-static/stops?limit=2&sort=-stop_name" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["items"]))' 2>/dev/null || echo error)
  expect "a query of two parameters arrives once (limit=2 honoured, no duplicate sort)" "$items" 2
else
  echo "skip the query check: the graph holds no sta-public-transport.gtfs-static"
fi
not_unrouted "the served bucket is routed to MinIO" "$(routed "$base/opendatahub-served/netex/")"
not_unrouted "scratch objects are routed to MinIO" "$(routed "$base/catalog-internal/scratch/x")"
not_unrouted "snapshots are routed to MinIO" "$(routed "$base/catalog-internal/snapshots/x")"
for prefix in tiles transit-graph opendatahub-served; do
  for method in PUT POST DELETE; do
    expect "$method on /$prefix/ is refused" "$(status -X "$method" "$base/$prefix/x")" 403
  done
done
for path in /catalog-internal/scratch/x /tiles/x /transit-graph/x.y /opendatahub-served/x; do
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
