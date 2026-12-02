#!/bin/sh
# Usage: publish.sh map-element|search-element
#
# Publishes a built element (apps/<element>/dist) to the local webcomponent store as a hidden widget
# with the store's CLI, then writes where its consumer finds it to deploy/local/.env and recreates
# that service when it changed:
#   map-element     odh-map-view.js  TRUSTED_STORE_WIDGETS              console
#   search-element  odh-search.js    SEARCH_ELEMENT_URL, _INTEGRITY     website
# The console takes the map element as a trusted store widget: its uuid, version tag and file with
# its hash, as JSON by element tag (OPENDATAHUB_TRUSTED_STORE_WIDGETS).
#
# A published version never changes, so the version tag carries a hash of the file: the same build
# is published once and found again, a changed build is a new version. Each element carries its own
# wcs-manifest.json and wcs-logo.png, the ones its release workflow pushes to the test and prod stores.
# The store tells widgets apart by the manifest's repositoryUrl, so two elements of this repository
# need two values (the second carries a #<element> fragment); with one value the second push would
# rewrite the first widget.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
ELEMENT=${1:-map-element}
case "$ELEMENT" in
  map-element) BUNDLE=odh-map-view.js WIDGET=odh-map-view SERVICE=console ;;
  search-element) BUNDLE=odh-search.js WIDGET=odh-search SERVICE=website ;;
  *) echo "Usage: $0 map-element|search-element" >&2; exit 2 ;;
esac
APP="$ROOT/apps/$ELEMENT"
STORE_SRC=${WCSTORE_SRC:-$ROOT/../opendatahub-webcomponent-store}
COMPOSE="docker compose -f $HERE/../docker-compose.yml"
FILE="$APP/dist/$BUNDLE"
ENV_FILE="$HERE/../.env"
PUBLIC=${WCSTORE_PUBLIC_URL:-http://webcomponents.localhost:8800}

[ -f "$FILE" ] || { echo "Build the element first: pnpm --filter @opendatahub/$ELEMENT build" >&2; exit 1; }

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

# The CLI reads the manifest, the logo and dist/ from one directory.
STAGE=$(mktemp -d)
OUT=$(mktemp)
trap 'rm -rf "$OUT" "$STAGE"' EXIT
mkdir "$STAGE/dist"
cp "$FILE" "$STAGE/dist/"
cp "$APP/wcs-manifest.json" "$APP/wcs-logo.png" "$STAGE/"

# The client secret is a throwaway dev value, the same as in realm-noi-local.json.
set +e
docker run --rm --network opendatahub-local -v "$STAGE:/wc:ro" \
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
ID=$(curl -fsS -H "Host: webcomponents.localhost:8800" http://127.0.0.1:8800/webcomponent/$WIDGET |
  node -p "JSON.parse(require('fs').readFileSync(0, 'utf8')).uuid")
URL="$PUBLIC/dist/$ID/$TAG/$BUNDLE"

curl -fsS -o /dev/null -H "Host: webcomponents.localhost:8800" "http://127.0.0.1:8800/dist/$ID/$TAG/$BUNDLE"

case "$ELEMENT" in
  map-element)
    KEYS='^TRUSTED_STORE_WIDGETS='
    WANTED="TRUSTED_STORE_WIDGETS='{\"$WIDGET\":{\"id\":\"$ID\",\"version\":\"$TAG\",\"scripts\":[{\"url\":\"$URL\",\"integrity\":\"$INTEGRITY\"}]}}'"
    ;;
  search-element)
    KEYS='^SEARCH_ELEMENT_'
    WANTED="SEARCH_ELEMENT_URL=$URL
SEARCH_ELEMENT_INTEGRITY=$INTEGRITY"
    ;;
esac

touch "$ENV_FILE"
CURRENT=$(grep -sE "$KEYS" "$ENV_FILE" || true)
if [ "$CURRENT" != "$WANTED" ]; then
  { grep -vE "$KEYS" "$ENV_FILE" || true; echo "$WANTED"; } > "$ENV_FILE.tmp"
  mv "$ENV_FILE.tmp" "$ENV_FILE"
  $COMPOSE up -d --no-deps $SERVICE
fi
echo "$ELEMENT: $URL"
echo "integrity: $INTEGRITY"
