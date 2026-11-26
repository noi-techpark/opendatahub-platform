#!/bin/sh
# Gives the Databrowser client of the running Keycloak the origin the stack serves it at. A fresh
# import already has it (realm-noi-local.json); a Keycloak imported before it has only the dev server
# origin, and --import-realm skips a realm that exists. Safe to run again.
set -eu

COMPOSE="docker compose -f $(dirname "$0")/../docker-compose.yml"
CLIENT=it.bz.opendatahub.databrowser
ORIGIN=http://databrowser.localhost:8800

kcadm() { $COMPOSE exec -T keycloak /opt/keycloak/bin/kcadm.sh "$@"; }

kcadm config credentials --server http://localhost:8080/auth --realm master --user admin --password admin > /dev/null
id=$(kcadm get clients -r noi -q "clientId=$CLIENT" --fields id --format csv --noquotes | tr -d '\r')
if [ -z "$id" ]; then
  echo "client $CLIENT is missing from realm noi; import the realm file or reset the stack" >&2
  exit 1
fi
kcadm update "clients/$id" -r noi \
  -s baseUrl="$ORIGIN/" \
  -s "redirectUris=[\"$ORIGIN/*\",\"http://localhost:3000/*\",\"http://localhost:3001/*\"]" \
  -s "webOrigins=[\"$ORIGIN\",\"http://localhost:3000\",\"http://localhost:3001\"]" > /dev/null
echo "client $CLIENT allows $ORIGIN"
