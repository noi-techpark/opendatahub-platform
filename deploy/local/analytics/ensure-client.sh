#!/bin/sh
# Gives the running Keycloak the Analytics client with the origin the stack serves it at. A fresh import
# already has it (realm-noi-local.json); a Keycloak imported before it lacks the client, and
# --import-realm skips a realm that exists. Creates or updates it; safe to run again.
set -eu

COMPOSE="docker compose -f $(dirname "$0")/../docker-compose.yml"
CLIENT=odh-mobility-analytics
ORIGIN=http://analytics.localhost:8800

kcadm() { $COMPOSE exec -T keycloak /opt/keycloak/bin/kcadm.sh "$@"; }

kcadm config credentials --server http://localhost:8080/auth --realm master --user admin --password admin > /dev/null
id=$(kcadm get clients -r noi -q "clientId=$CLIENT" --fields id --format csv --noquotes | tr -d '\r')
if [ -z "$id" ]; then
  kcadm create clients -r noi \
    -s clientId="$CLIENT" \
    -s name="Open Data Hub Analytics" \
    -s enabled=true \
    -s publicClient=true \
    -s standardFlowEnabled=true \
    -s directAccessGrantsEnabled=false \
    -s implicitFlowEnabled=false \
    -s serviceAccountsEnabled=false \
    -s protocol=openid-connect \
    -s 'attributes."pkce.code.challenge.method"=S256' \
    -s 'attributes."post.logout.redirect.uris"=+' > /dev/null
  id=$(kcadm get clients -r noi -q "clientId=$CLIENT" --fields id --format csv --noquotes | tr -d '\r')
fi
kcadm update "clients/$id" -r noi \
  -s baseUrl="$ORIGIN/" \
  -s "redirectUris=[\"$ORIGIN/*\",\"http://localhost:8999/*\"]" \
  -s "webOrigins=[\"$ORIGIN\",\"http://localhost:8999\"]" > /dev/null
echo "client $CLIENT allows $ORIGIN"
