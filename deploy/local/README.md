# Local ecosystem

One Keycloak, IAM and an nginx front for every Open Data Hub frontend and API, in compose
(`docker-compose.yml`, project `opendatahub-platform`). Start it from the repository root
with `make up`. Every credential here is a throwaway dev value.

## Hosts

The browser uses `http://<name>.localhost:8800`. The port is fixed: the realm's redirect URIs
and the identity providers' URLs name it.

| Name            | Routed to                                                     | Notes                                                                                                                                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth`          | `keycloak:8080`, path `/auth`                                 | admin console login `admin` / `admin`, dev only                                                                                                                                                                                                                                                       |
| `account`       | `iam:4010`                                                    | IAM: `/v1/me*`, tokens, account console                                                                                                                                                                                                                                                               |
| `catalog`       | `edge:4011`                                                   | the catalog's APIs behind IAM's hook: `/v1/`, `/orchestrator/`, `/swagger/`, `/apispec`; without it: `/tiles/` (geo-api), `/public-transport-querify/` (never `/public-transport-querify/ingest`), `/opendatahub-served/` and signed GET and HEAD of `/catalog-internal/{scratch,snapshots}/` (MinIO) |
| `console`       | `console:8080`                                                | the console app, built from `apps/console` by `deploy/app.Dockerfile`                                                                                                                                                                                                                                 |
| `discovery`     | `discovery:8080`                                              | the public catalog, built from `apps/discovery`                                                                                                                                                                                                                                                       |
| `backoffice`    | `backoffice:8080`                                             | the backoffice, built from `apps/backoffice`                                                                                                                                                                                                                                                          |
| `databrowser`   | `databrowser:80`                                              | the Open Data Hub Databrowser, built from the `opendatahub-databrowser` checkout (`DATABROWSER_SRC`)                                                                                                                                                                                                  |
| `analytics`     | `analytics:80`                                                | the Open Data Hub Analytics, built from the `opendatahub-analytics-v2` checkout (`ANALYTICS_SRC`)                                                                                                                                                                                                     |
| `website`       | `website:1313`                                                | the Open Data Hub website, built from the `opendatahub-website` checkout (`WEBSITE_SRC`)                                                                                                                                                                                                              |
| `webcomponents` | `wcstore-cdn:5002` for `/dist/`, `wcstore-api:5001` otherwise | the webcomponent store: published files and its API                                                                                                                                                                                                                                                   |
| `mail`          | `mailpit:8025`                                                | the inbox of every mail Keycloak and IAM send (the confirmation of an email change); nothing leaves the stack                                                                                                                                                                                         |

The `front` service is the only one publishing a host port, `127.0.0.1:8800`.
`server_name` matching ignores the port, so each name works with and without the suffix.

## The webcomponent store

`wcstore-api` (the store's data service), `wcstore-cdn` (its delivery service) and `wcstore-db` (their
Postgres, volume `wcstore-db`; published files are in the volume `wcstore-workspace`) are built from
the checkout `opendatahub-webcomponent-store` next to this repository (`WCSTORE_SRC` overrides it; use
the branch `feat/hidden-components`, which has hidden widgets, immutable versions and the open `/dist`).
The first `make up` builds them with Maven inside Docker, which takes a few minutes.
`front` serves them at `http://webcomponents.localhost:8800`: `/dist/<id>/<version>/<file>` is the
delivery service (public, `Access-Control-Allow-Origin: *`, immutable for a version), everything
else the API, whose `/admin` routes need a bearer token of the realm `noi`.

`make map-element` (also the last step of `make up`) builds `apps/map-element` and runs
`webcomponents/publish.sh`:

1. `webcomponents/ensure-client.sh` creates the Keycloak client `opendatahub-webcomponent-store-cli`
   (client credentials, dev secret) in a Keycloak that was imported before the realm file had it;
2. the store's CLI image (`odh-wcstore-cli:local`, built from the store checkout) pushes the element as
   a hidden widget with the version tag `<package version>-<hash of the file>`, so the same build is
   published once and a changed one is a new immutable version;
3. the version is written to `deploy/local/.env` (ignored by git) as `TRUSTED_STORE_WIDGETS`, the JSON
   `{"odh-map-view": {"id", "version", "scripts": [{"url", "integrity"}]}}`, and the console is
   recreated when it changed. The console's `OPENDATAHUB_TRUSTED_STORE_WIDGETS` takes it: the map is a
   trusted store widget of the console's registration, and its Content-Security-Policy adds the file
   to `script-src`. While it is empty the console does not offer the map.

See it: sign in at `http://console.localhost:8800`, add "Map with dataset rail"; the page loads
`http://webcomponents.localhost:8800/dist/<id>/<tag>/odh-map-view.js`. The store lists no hidden widget,
but `curl http://webcomponents.localhost:8800/webcomponent/odh-map-view` describes it.
Test and prod set the same value in `deploy/chart/console/test.yaml` and `prod.yaml`.

`make search-element` (also run by `make up`) does the same for `apps/search-element`, the element
`<odh-search>` of the website: `publish.sh search-element` pushes it as a hidden widget (with the
app's own `wcs-manifest.json` and `wcs-logo.png`; the store tells widgets apart by `repositoryUrl`, hence
the `#search-element` fragment) and writes `SEARCH_ELEMENT_URL` and
`SEARCH_ELEMENT_INTEGRITY` to `.env`. It then recreates the `website` service.

## Account changes and mail

The console's Profile page changes a person's name, email and password through IAM (`/v1/me*`, see
`opendatahub-iam/docs/account-management.md`). IAM does it with Keycloak's admin API, which needs three
things the realm file now has: `manage-users` on the service account of `odh-iam`, the direct access grant
on that confidential client (IAM checks the current password with it and closes the session at once) and
an SMTP server on the realm for the mails Keycloak sends itself (a password reset, in Keycloak's own wording). `mailpit` is that
server, and IAM's too: it keeps every mail instead of sending it, and `front` serves its inbox at
`http://mail.localhost:8800`. An email change leaves the address as it is and has IAM mail a signed link to the
new one (`IAM_SMTP_*`, `IAM_EMAIL_CHANGE_SECRET`, `IAM_CONSOLE_ORIGIN` of the `iam` service); open the inbox, follow
the link in the console, and the address changes, verified, while the old address gets a notice. A password change
ends the person's other sessions. The `opendatahub` email theme is gone: it only reworded the old verification mail.

A Keycloak imported before these settings keeps its realm, because `--import-realm` skips a realm that
exists: `make up` runs `iam/ensure-account-management.sh`, which sets them through `kcadm` and is safe
to run again. Recreate `iam` after pulling a new IAM (`docker compose -f deploy/local/docker-compose.yml up -d --build --no-deps iam`).

## The Databrowser

`databrowser` is the static build of `databrowser/` in the checkout `opendatahub-databrowser` next to
this repository (`DATABROWSER_SRC` overrides it; use the branch `feat/catalog-integration`), copied into
the image as the build context `src` and built by Vite with the `VITE_APP_*` values of the service's
`build.args`: the local catalog (`http://catalog.localhost:8800/v1`), the tool id `databrowser`, the
console (`VITE_APP_CONSOLE_URL`, where "Pin to dashboard" goes), the local Keycloak (realm `noi`, client
`it.bz.opendatahub.databrowser`) and, for the data APIs and uploads, the testing environment. The
sign-in uses the local Keycloak, which the public data APIs do not know and answer with 401 when a token
is sent, so the build sets `VITE_APP_DATA_API_AUTH=false`: sign-in works, data requests are anonymous. nginx serves it with the history fallback of the repository's own
configuration. `make up` rebuilds it; a change to the source needs
`docker compose -f deploy/local/docker-compose.yml up -d --build --force-recreate --no-deps databrowser`.
`front` serves it at `http://databrowser.localhost:8800`, and the console's
`OPENDATAHUB_DATABROWSER_URL` names that origin, so the console accepts table pins from it.

The client's redirect URIs and web origins are in `realm-noi-local.json`. A Keycloak imported before
that entry keeps the old client, because `--import-realm` skips a realm that exists:
`make up` runs `databrowser/ensure-client.sh`, which updates it through `kcadm`, and it is safe to
run again.

## The Analytics

`analytics` is the static build of the checkout `opendatahub-analytics-v2` next to this repository
(`ANALYTICS_SRC` overrides it; use the branch `feat/catalog-integration`), copied into the image as the
build context `src` and built by Vite with the `VITE_*` values of the service's `build.args`: the local
catalog (`VITE_ODH_CATALOG_API_URI`, `http://catalog.localhost:8800/v1`) and discovery
(`VITE_ODH_DISCOVERY_URI`, where its "back to the catalog" links go), the local Keycloak (realm `noi`, client
`odh-mobility-analytics`, silent check-sso at `/silent-check-sso.html`) and, for the data, the public
production timeseries and content APIs (`VITE_ODH_MOBILITY_API_URI`, `VITE_ODH_CONTENT_API_URI`), which are
the ones the catalog's distributions point to. nginx serves it with the history fallback of the repository's
own configuration. `make up` rebuilds it; a change to the source needs
`docker compose -f deploy/local/docker-compose.yml up -d --build --force-recreate --no-deps analytics`.
`front` serves it at `http://analytics.localhost:8800`; the catalog's tool "Open in Analytics" opens
`http://analytics.localhost:8800/catalog/distributions/{distributionId}` (a station:
`.../records/{recordId}`), and IAM's tool list and the console's `OPENDATAHUB_ANALYTICS_URL` name the same origin.

The production data APIs do not know the local Keycloak and answer 401 to its token, so the build sets
`VITE_ODH_DATA_API_AUTH=false`: sign-in works, data requests are anonymous and the map draws signed in as well.

The client's redirect URIs and web origins are in `realm-noi-local.json`. A Keycloak imported before that
entry has no such client: `make up` runs `analytics/ensure-client.sh`, which creates or updates it through
`kcadm`, and it is safe to run again.

## The website

`website` is Hugo (the version of the website repository's `docker/dockerfile-hugo`, environment `local`)
over the checkout `opendatahub-website` next to this repository (`WEBSITE_SRC` overrides it), copied into
the image as the build context `site`: `make up` rebuilds it, and a change to the website needs
`docker compose -f deploy/local/docker-compose.yml up -d --build --no-deps website`. `front` serves it at
`http://website.localhost:8800`.

Its `local` configuration (`src/config/local/` of the website) puts `<odh-search>` at the top of the
home page, sending searches to `http://discovery.localhost:8800`; the website's other widgets stay on the
testing store. The file of the element and its hash come from `SEARCH_ELEMENT_URL` and
`SEARCH_ELEMENT_INTEGRITY` (passed as `HUGO_SEARCH_ELEMENT_URL` and `HUGO_SEARCH_ELEMENT_INTEGRITY`);
while the URL is empty the home page keeps its mission section. The catalog's public reads answer
`Access-Control-Allow-Origin: *`, so the element's dataset count needs no CORS setting; the edge's own
answers (401 and the like) allow `website.localhost:8800`.

## Browser and containers

- **The browser** always goes through `front`: `auth.localhost`, `account.localhost`, and so on.
- **Containers** use the service names on the network `opendatahub-local`: `keycloak:8080`,
  `iam:4010`, `edge:4011`, `postgres:5432`. IAM reaches Keycloak at `http://keycloak:8080/auth`.
- **The `*.localhost` names also resolve inside the network**: `front` carries them as network
  aliases and listens on 8800 there too. Keycloak's identity providers use them for the
  back-channel calls (token, user info, keys) to the `idp-dev` realm, so issuer and URLs are one
  name.
- **The catalog stack** (its own compose, in `opendatahub-catalog`) joins `opendatahub-local` and carries
  the aliases `catalog-metadata-api` and `catalog-orchestrator` there. Start this stack first. The
  edge routes `catalog.localhost` to those aliases through IAM's `auth_request` hook; the catalog's
  services reach IAM at `iam:4010` (keys and `/v1/token`).

## Why the issuer is the browser-facing URL

A token's `iss` is fixed when Keycloak issues it, and every verifier compares it with a
configured value. Keycloak runs with `KC_HOSTNAME=http://auth.localhost:8800/auth`, so the issuer is
`http://auth.localhost:8800/auth/realms/noi` whether a token was fetched by a browser or by a
container, and the same in test and prod apart from the host (`auth.opendatahub.com`).

IAM calls Keycloak directly, not through the front. It gets the internal URL in
`IAM_KEYCLOAK_URL` (`http://keycloak:8080/auth`) and the issuer it must expect in
`IAM_KEYCLOAK_ISSUER`.

## Data

Keycloak and IAM keep their data in the `postgres` service (databases `keycloak` and `iam`,
created by `postgres/init.sql` on first start) in the volume `pgdata`. Users registered locally
survive `make down`. `make reset` deletes the volumes, and realms are imported again from
`keycloak/*.json` (`--import-realm` imports a realm only when it does not exist yet).

## Realms

`keycloak/` is mounted read-only into Keycloak's import folder. `realm-noi-local.json` is the realm
`noi`; `realm-idp-dev.json` is the second realm brokered as NOI Techpark, Eurac Research / unibz
and YANOVIS. `node --test keycloak/realm.test.mjs` (part of `make check`) checks the files.

## Login theme

`../keycloak-theme/opendatahub/` is the Keycloak login theme, mounted read-only into Keycloak at
`/opt/keycloak/themes/opendatahub` and set as the realm `noi`'s login theme (`"loginTheme"` in the
realm file). It reproduces the mockup's sign-in and register pages (`AuthLayout` of the design
system) for every Keycloak page: login with the form above "or sign in with" and the identity-provider buttons, register,
forgot and update password, verify email, profile review after a first login through a provider,
info and error. Every page links back to the client's `baseUrl` ("Back to home", and the logo). Messages are in English, Italian and German. Pages with no override (one-time
codes, the authenticator setup with its QR code, passkey registration and sign-in, authenticator
choice) use the parent theme's templates inside the same layout. They render through the theme's
`field.ftl` macros (all the parent's, `errorIcon` included), its `odh-*` classes and the parent's
import map and passkey scripts; page-specific markup of the parent, such as the setup steps,
keeps the browser's default styling. The login page offers the passkey button when the realm's
passkey sign-in is on.

- **Parent:** `keycloak.v2`. It carries every template and the field, error and password-policy
  markup Keycloak keeps current; the theme drops PatternFly (`stylesCommon=` empty), points the
  `kc*Class` properties at its own `odh-*` classes and replaces the layout, the field and button
  macros and the pages above. Parent `base` would leave the one-time-code, passkey and
  authenticator pages without any markup.
- **Assets:** `design/` (tokens, fonts, logo) is copied from the installed design system,
  `opendatahub-vue-design`, by `make theme` and committed; run it when the design system release
  changes. `css/odh.css` is hand-written against those tokens.
- **Iterating:** `make up` starts Keycloak with the theme mounted. `start-dev` does not cache
  themes, so editing a template, a stylesheet or a message and reloading the page is enough.
  An existing realm keeps its settings on import, so set the theme once with
  `docker compose -f deploy/local/docker-compose.yml exec keycloak /opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080/auth --realm master --user admin --password admin`
  followed by `... update realms/noi -s loginTheme=opendatahub`; a fresh import has it.
- **Check:** `deploy/keycloak-theme/check.mjs` drives the running stack with Playwright: screenshots
  of login (1280 and 390 wide), register and forgot password, then sign-in as `editor` and through
  "NOI Techpark" as `noi.user`, both ending on `console.localhost:8800`, and follows "Back to home" from
  login, register and forgot password to discovery and the console (375 and 1280 wide), failing when
  the app sends the person back to Keycloak. The platform has no
  Playwright dependency yet; run it as described at the top of the script, for example
  `PLAYWRIGHT_MODULE=<path to @playwright/test/index.mjs> SHOTS=/tmp/theme node deploy/keycloak-theme/check.mjs`.

## Layout

- `postgres/init.sql`: creates the two databases.
- `iam/ensure-account-management.sh`: see "Account changes and mail".
- `iam/config.json`: IAM's policy file for the local stack, mounted at `/etc/iam-platform/config.json`
  (`IAM_CONFIG`). It is a copy of `config/dev.json` of the IAM repository and must stay in step
  with it, except for the `databrowser` and `analytics` tool URLs, which name the local Databrowser and Analytics (the
  console's "My tools" tiles open them); IAM reads the file at start, so a change needs `docker compose restart iam`. The
  service keys come from `IAM_SERVICE_KEY_*` in the compose file.
- IAM's `IAM_CORS_ORIGINS` in the compose file lists the browser origins (the three `*.localhost:8800`
  apps and the Vite dev ports 5181 to 5183) that may call `/v1/me*`. Each origin must be lower-case
  and omit the default port, exactly as a browser sends it; IAM refuses to start otherwise.
- `edge/nginx.conf`, `edge/catalog-hooked.conf`: the edge nginx. IAM's `auth_request` hook
  (`/v1/forward-auth/catalog`, service key `IAM_SERVICE_KEY_CATALOG`) runs for every request to
  `catalog.localhost`, anonymous ones included, and its `Authorization` header replaces the client's;
  the 401 the edge answers carries the CORS header of the app origins. The catalog APIs answer CORS
  themselves for the same origins (`CORS_ORIGINS` of the catalog's compose).
- The edge also routes, without the hook, what the catalog's browser pages read: `/tiles/` to geo-api
  (`catalog-geo-api:8090`), `/opendatahub-served/` to MinIO's public bucket and the two presigned-URL
  prefixes `/catalog-internal/scratch/` and `/catalog-internal/snapshots/` (read-only, the Host the
  browser sent, no Authorization; never the bucket root), and `/public-transport-querify/` to public-transport-querify
  (`catalog-public-transport-querify:8091`, the prefix stripped; GET, HEAD and OPTIONS, the service answering CORS
  itself; the path and query go upstream exactly as the client encoded them, so an id's `%2F` and `%3A`
  survive, and a path not in normal form gets 400). Its ingest (`/public-transport-querify/ingest`
  and below, in any spelling that normalises to it) is never routed: the edge answers its own 404. These
  routes need the aliases `catalog-geo-api`, `catalog-public-transport-querify` and `catalog-minio` of the catalog
  stack on this network and answer 502 until it is up.
- `edge/check.sh`: run it after changing the edge config. Against the running edge it checks that bodies
  above the hook's default limit reach the API, that an oversized body gets a 413 with the CORS header,
  and that the routes above exist, skip the hook, refuse writes and never route ingest. It then starts a
  throwaway copy of the edge config and a stub public-transport-querify that echoes the request URI, on their own
  internal docker network with no host port, and checks that an encoded path and its query arrive as
  sent and that every ingest variant (`%69ngest`, `//ingest`, `x/../ingest`) is refused; it needs
  docker. Two optional variables repeat the checks through graphs public-transport-querify has loaded, and
  then need `jq`; unset, the check prints `skip`, set, a graph that is missing or does not show the
  property fails:
  - `CHECK_TRANSIT_SLASH_ID=<distribution-id>/<type>`: a type whose first entity id holds a slash
    (locally `sta-public-transport.netex/route`); that entity must be found by its encoded id.
  - `CHECK_TRANSIT_SORTED=<distribution-id>/<type>/<column>`: a type with at least two entities and a
    sortable column (locally `sta-public-transport.gtfs-static/stops/stop_name`); `?limit=2&sort=-<column>`
    must answer two entities.
- `front/nginx.conf`: the Host routing, the store's included.
- `webcomponents/`: `ensure-client.sh` and `publish.sh`, see above.
- `website/Dockerfile`: Hugo and the website's sources, see above.
- `console`, `discovery` and `backoffice` services: the image of `apps/<name>`, built from this repository alone. Its
  `OPENDATAHUB_*` variables are the local `/config.js`; `make up` rebuilds it.
- `../keycloak-theme/`: the login theme (see above) and its asset build and browser check.
