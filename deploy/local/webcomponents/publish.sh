#!/bin/sh
# Publishes the built map element (apps/map-element/dist) to the local webcomponent store as a
# hidden widget with the store's CLI, then writes where the console finds it to deploy/local/.env
# (MAP_ELEMENT_URL and MAP_ELEMENT_INTEGRITY) and recreates the console when that changed.
#
# A published version never changes, so the version tag carries a hash of the file: the same build
# is published once and found again, a changed build is a new version.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
APP="$ROOT/apps/map-element"
STORE_SRC=${WCSTORE_SRC:-$ROOT/../opendatahub-webcomponent-store}
COMPOSE="docker compose -f $HERE/../docker-compose.yml"
FILE="$APP/dist/odh-map-view.js"
ENV_FILE="$HERE/../.env"
PUBLIC=${WCSTORE_PUBLIC_URL:-http://webcomponents.localhost:8800}

[ -f "$FILE" ] || { echo "Build the element first: pnpm --filter @opendatahub/map-element build" >&2; exit 1; }

"$HERE/ensure-client.sh"

INTEGRITY="sha384-$(openssl dgst -sha384 -binary "$FILE" | openssl base64 -A)"
VERSION=$(node -p "require('$APP/package.json').version")
TAG="$VERSION-$(openssl dgst -sha256 -hex "$FILE" | sed 's/.*= //' | cut -c1-8)"

# The CLI image is rebuilt when the CLI's sources changed, which the label of the image records.
CLI_SRC=$(find "$STORE_SRC/webcompstore-cli" -type f -not -path '*/py-env/*' -not -name '*.pyc' | sort |
  xargs sha256sum | sha256sum | cut -c1-16)
[ "$(docker image inspect -f '{{index .Config.Labels "odh.src"}}' odh-wcstore-cli:local 2>/dev/null)" = "$CLI_SRC" ] ||
  docker build -t odh-wcstore-cli:local --label "odh.src=$CLI_SRC" \
    -f "$STORE_SRC/webcompstore-cli/docker/Dockerfile" "$STORE_SRC/webcompstore-cli"

# The client secret is a throwaway dev value, the same as in realm-noi-local.json.
OUT=$(mktemp)
trap 'rm -f "$OUT"' EXIT
set +e
docker run --rm --network opendatahub-local -v "$APP:/wc:ro" \
  -e WC_PATH=/wc/ \
  -e API_URL_TEST=http://wcstore-api:5001/ \
  -e KEYCLOAK_URL_TEST=http://auth.localhost:8800/auth/ \
  -e KEYCLOAK_REALM_TEST=noi \
  -e KEYCLOAK_CLIENT_ID_TEST=opendatahub-webcomponent-store-cli \
  -e KEYCLOAK_CLIENT_SECRET=opendatahub-webcomponent-store-cli-local-secret \
  odh-wcstore-cli:local python webcompstore-cli.py --push "$TAG" > "$OUT" 2>&1
STATUS=$?
set -e
cat "$OUT"
if [ $STATUS -ne 0 ] && ! grep -q "already published" "$OUT"; then
  echo "Publishing failed (exit $STATUS)." >&2
  exit $STATUS
fi

# The store gives the widget its id on the first push; a hidden widget is found by its short name.
ID=$(curl -fsS -H "Host: webcomponents.localhost:8800" http://127.0.0.1:8800/webcomponent/odh-map-view |
  node -p "JSON.parse(require('fs').readFileSync(0, 'utf8')).uuid")
URL="$PUBLIC/dist/$ID/$TAG/odh-map-view.js"

curl -fsS -o /dev/null -H "Host: webcomponents.localhost:8800" "http://127.0.0.1:8800/dist/$ID/$TAG/odh-map-view.js"

touch "$ENV_FILE"
CURRENT=$(grep -s '^MAP_ELEMENT_' "$ENV_FILE" || true)
WANTED="MAP_ELEMENT_URL=$URL
MAP_ELEMENT_INTEGRITY=$INTEGRITY"
if [ "$CURRENT" != "$WANTED" ]; then
  { grep -v '^MAP_ELEMENT_' "$ENV_FILE" || true; echo "$WANTED"; } > "$ENV_FILE.tmp"
  mv "$ENV_FILE.tmp" "$ENV_FILE"
  $COMPOSE up -d --no-deps console
fi
echo "map element: $URL"
echo "integrity:   $INTEGRITY"
