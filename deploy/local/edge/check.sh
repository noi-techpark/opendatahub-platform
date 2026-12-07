#!/usr/bin/env bash
# Checks the edge in front of the catalog (http://catalog.localhost:8800). Against the running edge:
# request bodies reach the API up to its 32 MiB limit, past it the edge answers 413 with the CORS
# header, and the IAM hook never refuses a body itself; the public routes to geo-api, public-transport-querify
# and MinIO exist, are read-only and skip the hook; public-transport-querify's ingest is never routed; neither
# the front nor the edge logs a presigned URL's query string.
# Against a throwaway copy of the edge config and a stub upstream: an encoded path and its query
# reach public-transport-querify as sent, and every ingest variant is refused. Needs the local stack up and
# docker; writes nothing (every PUT is anonymous and ends in a 401). The routes to geo-api,
# public-transport-querify and MinIO answer 502 until the catalog stack is up. CHECK_TRANSIT_SLASH_ID and
# CHECK_TRANSIT_SORTED (deploy/local/README.md) add the same checks through loaded graphs; they need jq.
set -euo pipefail
base=${CATALOG_EDGE_URL:-http://catalog.localhost:8800}
origin=${CHECK_ORIGIN:-http://backoffice.localhost:8800}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
head -c 1500000 /dev/zero | tr '\0' 'a' >"$tmp/1500k"
head -c 34000000 /dev/zero | tr '\0' 'a' >"$tmp/34m"

status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
fail() { echo "FAIL $1" >&2; exit 1; }
expect() {
  [[ $2 == "$3" ]] || fail "$1: got $2, want $3"
  echo "ok   $1: $2"
}

expect "a 1.5 MB body passes the hook and reaches the API (401, not 500)" \
  "$(status -X PUT -H 'Content-Type: application/json' --data-binary @"$tmp/1500k" "$base/v1/collections/edge-check")" 401
expect "a 1.5 MB body reaches the engine API (401, not 500)" \
  "$(status -X POST -H 'Content-Type: application/json' --data-binary @"$tmp/1500k" "$base/orchestrator/flow-runs")" 401
headers=$(curl -s -i -o - -H "Origin: $origin" -X PUT -H 'Content-Type: application/json' --data-binary @"$tmp/34m" "$base/v1/collections/edge-check")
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
not_unrouted "reads are routed to public-transport-querify" "$(routed "$base/public-transport-querify/edge-check.gtfs")"
for path in /public-transport-querify/ingest /public-transport-querify/ingest/edge-check.gtfs /public-transport-querify/%69ngest; do
  expect "$path is not routed" "$(routed "$base$path")" unrouted
  expect "OPTIONS on $path is not routed" "$(routed -X OPTIONS "$base$path")" unrouted
done
# The service answers CORS itself: a preflight passes the edge (502 until the catalog stack is up,
# never the edge's 403), and the edge adds no Access-Control-Allow-Origin of its own.
preflight=$(status -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: GET' "$base/public-transport-querify/edge-check.gtfs")
[[ $preflight != 403 ]] || { echo "FAIL the edge refuses public-transport-querify's preflight" >&2; exit 1; }
echo "ok   public-transport-querify preflight passes the edge: $preflight"
allow=$(curl -s -o /dev/null -D - -H "Origin: $origin" "$base/public-transport-querify/edge-check.gtfs" | grep -ci '^access-control-allow-origin:' || true)
[[ $allow -le 1 ]] || { echo "FAIL public-transport-querify answer carries Access-Control-Allow-Origin $allow times" >&2; exit 1; }
echo "ok   public-transport-querify answer carries Access-Control-Allow-Origin at most once: $allow"
# The same through a loaded graph, when the caller names one (see deploy/local/README.md): set,
# the property must hold; unset, the check is skipped and only the stub below proves it.
tg="$base/public-transport-querify"
if [[ -z ${CHECK_TRANSIT_SLASH_ID:-} ]]; then
  echo "skip an encoded id through a loaded graph: CHECK_TRANSIT_SLASH_ID is unset"
else
  [[ $(status "$tg/$CHECK_TRANSIT_SLASH_ID?limit=1") == 200 ]] || fail "the graph holds no $CHECK_TRANSIT_SLASH_ID"
  id=$(curl -s "$tg/$CHECK_TRANSIT_SLASH_ID?limit=1" | jq -r '.items[0]._id // empty | @uri')
  [[ $id == *%2F* ]] || fail "the first id of $CHECK_TRANSIT_SLASH_ID holds no slash: '$id'"
  expect "an id with an encoded slash is not decoded on its way to the service ($id)" \
    "$(status "$tg/$CHECK_TRANSIT_SLASH_ID/$id")" 200
fi
if [[ -z ${CHECK_TRANSIT_SORTED:-} ]]; then
  echo "skip a query of two parameters through a loaded graph: CHECK_TRANSIT_SORTED is unset"
else
  list=${CHECK_TRANSIT_SORTED%/*}
  column=${CHECK_TRANSIT_SORTED##*/}
  [[ $(status "$tg/$list?limit=1") == 200 ]] || fail "the graph holds no $list"
  items=$(curl -s -f "$tg/$list?limit=2&sort=-$column" | jq '.items | length' || echo error)
  expect "a query of two parameters arrives once (limit=2 honoured, sort=-$column valid)" "$items" 2
fi
not_unrouted "the served bucket is routed to MinIO" "$(routed "$base/opendatahub-served/netex/")"
not_unrouted "scratch objects are routed to MinIO" "$(routed "$base/catalog-internal/scratch/x")"
not_unrouted "snapshots are routed to MinIO" "$(routed "$base/catalog-internal/snapshots/x")"
for prefix in tiles public-transport-querify opendatahub-served; do
  for method in PUT POST DELETE; do
    expect "$method on /$prefix/ is refused" "$(status -X "$method" "$base/$prefix/x")" 403
  done
done
for path in /catalog-internal/scratch/x /tiles/x /public-transport-querify/x.y /opendatahub-served/x; do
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

# The encoded path, the query and the refused ingest variants, proved without any loaded data: a
# throwaway copy of this edge config proxies to a stub public-transport-querify that echoes the request URI.
# Both containers sit on their own internal network, with no host port.
here=$(cd "$(dirname "$0")" && pwd)
image=$(sed -n '/^  edge:/,/image:/s/^ *image: *//p' "$here/../docker-compose.yml")
run=edge-check-$$
cleanup_stub() { docker rm -f "$run-edge" "$run-stub" >/dev/null 2>&1 || true; docker network rm "$run" >/dev/null 2>&1 || true; }
trap 'cleanup_stub; rm -rf "$tmp"' EXIT
cat >"$tmp/stub.conf" <<'STUB'
events {}
http {
  server {
    listen 8091;
    location / {
      default_type text/plain;
      return 200 $request_uri;
    }
  }
}
STUB
docker network create --internal "$run" >/dev/null
docker create --name "$run-stub" --network "$run" --network-alias catalog-public-transport-querify "$image" >/dev/null
docker cp "$tmp/stub.conf" "$run-stub:/etc/nginx/nginx.conf"
docker create --name "$run-edge" --network "$run" "$image" >/dev/null
docker cp "$here/nginx.conf" "$run-edge:/etc/nginx/nginx.conf"
docker cp "$here/catalog-hooked.conf" "$run-edge:/etc/nginx/catalog-hooked.conf"
docker start "$run-stub" "$run-edge" >/dev/null
stub() { docker exec "$run-edge" curl -s --path-as-is -o - -w ' %{http_code}' "http://127.0.0.1:4011$1"; }
for _ in $(seq 50); do
  [[ $(stub /public-transport-querify/edge-check.x) == '/edge-check.x 200' ]] && break
  sleep 0.2
done
expect "the stub path reaches the stub public-transport-querify" "$(stub /public-transport-querify/edge-check.x)" '/edge-check.x 200'
expect "an encoded path and its query reach the service as sent" \
  "$(stub '/public-transport-querify/edge-check.x/a%2Fb%3Ac?limit=2&sort=-n')" '/edge-check.x/a%2Fb%3Ac?limit=2&sort=-n 200'
for path in /public-transport-querify/ingest /public-transport-querify/ingest/edge-check.x /public-transport-querify/%69ngest \
  /public-transport-querify/%69ngest/edge-check.x /public-transport-querify//ingest /public-transport-querify/x/../ingest '/public-transport-querify/ingest?x=1'; do
  expect "$path is refused before the service" "$(stub "$path")" '{"error":"not_found","message":"Not routed at the catalog edge."} 404'
done
# A presigned URL's signature is in its query string; neither the front nor the edge logs it.
secret="edge-check-signature-$RANDOM$RANDOM"
status "$base/catalog-internal/scratch/edge-check.x?X-Amz-Signature=$secret" >/dev/null
sleep 1
for service in front edge; do
  if docker compose -p opendatahub-platform logs --since 1m "$service" 2>&1 | grep -q "$secret"; then
    fail "the $service access log holds a presigned URL's signature"
  fi
done
echo "ok   no access log holds a query string"

for path in /%70ublic-transport-querify/edge-check.x //public-transport-querify/edge-check.x; do
  expect "$path, not in normal form, is refused" "$(stub "$path")" \
    '{"error":"bad_request","message":"The request is malformed or its path is not in normal form."} 400'
done
