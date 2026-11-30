#!/bin/sh
# Gives the running Keycloak what IAM's account routes (name, email and password changes from the
# console) need: the direct access grant on the confidential client odh-iam (how IAM checks a current
# password), manage-users for its service account, and the realm's SMTP server (the Mailpit of this
# stack, for the mails Keycloak sends itself, such as a password reset), with no email theme of the
# platform's own: the earlier one only reworded the verification mail of an email change, which IAM now
# sends itself. A fresh import already has all of it
# (realm-noi-local.json); a Keycloak imported before it keeps its realm, because --import-realm skips
# a realm that exists. Safe to run again.
set -eu

COMPOSE="docker compose -f $(dirname "$0")/../docker-compose.yml"
CLIENT=odh-iam

kcadm() { $COMPOSE exec -T keycloak /opt/keycloak/bin/kcadm.sh "$@"; }

kcadm config credentials --server http://localhost:8080/auth --realm master --user admin --password admin > /dev/null
id=$(kcadm get clients -r noi -q "clientId=$CLIENT" --fields id --format csv --noquotes | tr -d '\r')
if [ -z "$id" ]; then
  echo "client $CLIENT is missing from realm noi; import the realm file or reset the stack" >&2
  exit 1
fi
kcadm update "clients/$id" -r noi -s directAccessGrantsEnabled=true > /dev/null
kcadm add-roles -r noi --uusername "service-account-$CLIENT" --cclientid realm-management --rolename manage-users > /dev/null
kcadm update realms/noi \
  -s smtpServer.host=mailpit \
  -s smtpServer.port=1025 \
  -s smtpServer.from=noreply@opendatahub.localhost \
  -s 'smtpServer.fromDisplayName=Open Data Hub' \
  -s smtpServer.auth=false \
  -s smtpServer.ssl=false \
  -s smtpServer.starttls=false \
  -s emailTheme=base > /dev/null
echo "client $CLIENT may check passwords and manage users; the realm mails through mailpit"
