#!/bin/sh
# Writes /config.js, /robots.txt, the Content-Security-Policy include, the include of the console's
# widget host and its server on a host name of its own from OPENDATAHUB_* and refuses to start on a
# bad environment, naming each variable that is missing or wrong. The console's build lists the tags
# of its trusted store widgets in trusted-store-tags.json; a pin for any other tag refuses the start.
set -eu

node /opt/config/src/node/bin.ts /srv/runtime/config.js /srv/runtime/robots.txt /srv/runtime/csp.conf /srv/runtime/widget-host.conf /srv/runtime/widget-host-server.conf /srv/www/trusted-store-tags.json

exec nginx -e /dev/stderr -g 'daemon off;'
