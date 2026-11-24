#!/bin/sh
# Writes /config.js, /robots.txt and the Content-Security-Policy include from OPENDATAHUB_* and
# refuses to start on a bad environment, naming each variable that is missing or wrong.
set -eu

node /opt/config/src/node/bin.ts /srv/runtime/config.js /srv/runtime/robots.txt /srv/runtime/csp.conf

exec nginx -e /dev/stderr -g 'daemon off;'
