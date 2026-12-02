#!/bin/sh
# Writes /config.js, /robots.txt, the Content-Security-Policy include, the include of the console's
# widget host and its server on a host name of its own from OPENDATAHUB_* and refuses to start on a
# bad environment, naming each variable that is missing or wrong.
set -eu

node /opt/config/src/node/bin.ts /srv/runtime/config.js /srv/runtime/robots.txt /srv/runtime/csp.conf /srv/runtime/widget-host.conf /srv/runtime/widget-host-server.conf

exec nginx -e /dev/stderr -g 'daemon off;'
