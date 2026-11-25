#!/bin/sh
# Makes sure the realm noi of the running Keycloak has the client the store CLI signs in with. A
# fresh import already has it (realm-noi-local.json); a Keycloak imported before it does not, and
# --import-realm skips a realm that exists. Safe to run again.
set -eu

COMPOSE="docker compose -f $(dirname "$0")/../docker-compose.yml"
CLIENT=opendatahub-webcomponent-store-cli
SECRET=opendatahub-webcomponent-store-cli-local-secret # dev only, the realm file has the same value

kcadm() { $COMPOSE exec -T keycloak /opt/keycloak/bin/kcadm.sh "$@"; }

kcadm config credentials --server http://localhost:8080/auth --realm master --user admin --password admin > /dev/null
if [ -n "$(kcadm get clients -r noi -q "clientId=$CLIENT" --fields id --format csv --noquotes)" ]; then
  echo "client $CLIENT exists"
  exit 0
fi
kcadm create clients -r noi \
  -s clientId=$CLIENT \
  -s name="Webcomponent store CLI" \
  -s enabled=true \
  -s publicClient=false \
  -s secret=$SECRET \
  -s standardFlowEnabled=false \
  -s directAccessGrantsEnabled=false \
  -s serviceAccountsEnabled=true \
  -s protocol=openid-connect > /dev/null
echo "client $CLIENT created"
