# Open Data Hub platform

The Open Data Hub frontends, one pnpm workspace, and the local ecosystem they run in.

| Path                         | Holds                                                                   | Status                              |
| ---------------------------- | ----------------------------------------------------------------------- | ----------------------------------- |
| `apps/discovery`             | the public catalog (`discovery.opendatahub.com`)                        | here (iteration 1)                  |
| `apps/console`               | the user's private area (`console.opendatahub.com`)                     | here (dashboard, settings & tokens) |
| `apps/backoffice`            | the Open Data Hub backoffice (`backoffice.opendatahub.com`)             | here (catalog module)               |
| `apps/search-element`        | the catalog search as a webcomponent for the Hugo site                  | here                                |
| `apps/map-element`           | the map as a webcomponent, published to the webcomponent store          | here                                |
| `apps/changelog-element`     | the changelog as a webcomponent for any page, in the webcomponent store | here                                |
| `packages/config`            | runtime `config.js`, its validation, environment badge                  | here                                |
| `packages/api`               | clients and types generated from the catalog's and IAM's contracts      | here                                |
| `packages/auth`              | OIDC session shared by the apps, framework-free, with Vue bindings      | here                                |
| `packages/identity`          | the signed-in user, their tools and roles from IAM                      | here                                |
| `packages/typescript-config` | shared tsconfig bases                                                   | here                                |
| `packages/eslint-config`     | shared ESLint configs and the import boundaries between packages        | here                                |
| `packages/ui-shell`          | connects the design system's app shell to session, identity and i18n    | here                                |
| `packages/i18n`              | messages in en, it and de, locale shared with Keycloak, theme text      | here                                |
| `packages/catalog-ui`        | the catalog's data layer for the apps                                   | here                                |
| `packages/pin`               | the "Pin to dashboard" link contract and its builder                    | here                                |
| `packages/widgets`           | the dashboard's widgets as custom elements, their schemas, catalogue    | here                                |
| `deploy/local/`              | the local ecosystem: Keycloak, IAM, its edge and the front nginx        | here                                |

The work plan is in `opendatahub-catalog/docs/workpackages/frontend-integration/plan.md`.
The UI is built on the Open Data Hub design system, the package `opendatahub-vue-design` of
[noi-techpark/opendatahub-vue-design](https://github.com/noi-techpark/opendatahub-vue-design). The
workspace depends on one release tag (`catalog:` of `pnpm-workspace.yaml`), which pnpm fetches from
GitHub as a tarball; a new design system release is a new tag there and a changed entry here.

## Requirements

Node 22.18 or later (`.nvmrc`), pnpm (`corepack enable` reads the version from `package.json`), Docker with Compose. A checkout of `opendatahub-iam` next to this repository (`IAM_SRC` overrides
the path; use an absolute one).

## Run the local ecosystem

```
make up       # Keycloak, its Postgres, IAM, the edge, the front nginx, the webcomponent store, the Databrowser, Analytics, the website, then the map and search elements in the store
make down     # stop, keep the data
make reset    # stop, delete the data, start again
make logs
make map-element  # build the map element and publish it, hidden, to the local store
make search-element  # the same for the search element, which the website loads
make e2e      # Playwright against the running stack (see apps/console)
```

The only host port is `127.0.0.1:8800`, fixed: the realm's redirect URIs name it. Browsers resolve
`*.localhost` to the loopback address, so no `/etc/hosts` entries are needed.
`deploy/local/README.md` explains the routing and how containers reach each other.

| Host                                | Serves                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| http://auth.localhost:8800/auth     | Keycloak, realm `noi` (admin console: `admin` / `admin`, dev only)                |
| http://account.localhost:8800       | IAM and its account console                                                       |
| http://catalog.localhost:8800       | the catalog API through the edge (answers 502 until the catalog is wired)         |
| http://discovery.localhost:8800     | the public catalog (image built from `apps/discovery`)                            |
| http://console.localhost:8800       | the console app (image built from `apps/console`)                                 |
| http://backoffice.localhost:8800    | the backoffice app (image built from `apps/backoffice`)                           |
| http://databrowser.localhost:8800   | the Open Data Hub Databrowser (from `opendatahub-databrowser`, `DATABROWSER_SRC`) |
| http://analytics.localhost:8800     | the Open Data Hub Analytics (from `opendatahub-analytics-v2`, `ANALYTICS_SRC`)    |
| http://website.localhost:8800       | the Open Data Hub website (from `opendatahub-website`)                            |
| http://webcomponents.localhost:8800 | the webcomponent store: its API, and `/dist/` for the published files             |
| http://mail.localhost:8800          | the inbox of the mail Keycloak and IAM send (Mailpit), for an email change        |

### Personas

The console's Profile page changes a person's name, email and password; the personas are shared, so a
spec that changes one puts it back (`apps/console/e2e/profile.spec.ts`). An email change takes effect when the link mailed to
the new address (in `mail.localhost:8800`) is followed, and password checks are limited to five a minute per person. See
`deploy/local/README.md`, "Account changes and mail".

Every local user, its dev password and roles, and every client are listed in
[`deploy/local/keycloak/README.md`](deploy/local/keycloak/README.md).

## Develop

```
pnpm install
pnpm lint                 # turbo: ESLint of every package, and of the root and deploy/
pnpm format:check         # pnpm format writes
pnpm typecheck
pnpm test
pnpm gen:check            # the generated API types match the pinned contracts
make check                # all of the above plus the realm test
```

An app runs in the dev server with `pnpm --filter @opendatahub/console dev` (port 5182, which the
realm's redirect URIs allow; discovery is on 5181, `pnpm --filter @opendatahub/discovery dev`). `/config.js` is served from the `OPENDATAHUB_*` values of the app's
`.env`, which point at the local ecosystem; `.env.local` overrides them. Browsers
for the Playwright specs come with `pnpm --filter @opendatahub/console exec playwright install chromium`.
`make e2e` runs the specs against the images at `console.localhost:8800` and
`discovery.localhost:8800` and, for the backoffice, a build on 5183 (below); against the dev server run
`CONSOLE_URL=http://localhost:5182 pnpm --filter @opendatahub/console exec playwright test --project=app`.
In every app the `image` project checks what only the nginx image does (CSP, 404s, `robots.txt`, the
map's worker and the editors' style nonce) and always targets the local image. Each app also has an
accessibility spec: `@axe-core/playwright` scans its pages for WCAG 2.1 A and AA violations.

### The backoffice

`apps/backoffice` is the operators' app, on port 5183 in the dev server (`pnpm --filter
@opendatahub/backoffice dev`). It has one module, Catalog, under `/catalog`: Collections, Datasets,
Data services, Tools, the Timeseries index and Pipelines (flows with the canvas editor, runs with trace
links, the queues of the engine refreshed every 10 s, bindings, datasets, scripts under
`/catalog/pipelines/`; the queues as they look:
[`apps/backoffice/docs/queues.png`](apps/backoffice/docs/queues.png)). Every call goes through the
edge at `OPENDATAHUB_CATALOG_API_URL` with the Keycloak bearer. What a person sees comes from
`/v1/me/access` of IAM: `catalog-editor` opens the catalog pages, `pipeline-viewer`, `-operator` and
`-author` (cumulative) the Pipelines area, and a person with none of them gets a no-access page.
The pages sit in the `account` frame of the shell, the sections (`navigation/sections.ts`, shown by
role) as its sidebar groups. `OPENDATAHUB_STYLE_NONCE=true` (set for the backoffice) lets the code editors' injected styles carry a per-response nonce. `OPENDATAHUB_IMG_URLS` (optional, comma-separated, `https://*.example.com` allowed) lets the image load tool icons from other hosts. `OPENDATAHUB_TRACE_URL_TEMPLATE` (optional, an https URL with `{traceId}` and optionally `{spanId}`)
turns the trace ids of runs into links.

Its Playwright specs run against a build served by `vite preview` on 5183 (`pnpm --filter
@opendatahub/backoffice test:e2e`; the build, not the dev server, so edits during a run do not
reload the page, and a lock serialises runs because the realm allows only that origin). They need
the local ecosystem and the catalog stack up and seeded. The catalog specs register nothing (the
catalog cannot delete collections): they edit a seeded entity and save the original back. The flow and
script edit loops (`flow-edit-loop`, `script-edit-loop`) work on scratch artefacts, the flow
`e2e-backoffice-flow-edit` and the script `e2e.backoffice-script-edit`, created when missing, so the
seeded `content` flow and its scripts get no revisions. The scratch artefacts only gain inactive
revisions (the engine cannot delete one); the flow is active only inside a spec, and `afterAll`
returns it to what it was (inactive), or does nothing when `beforeAll` failed. `BACKOFFICE_URL=http://backoffice.localhost:8800`
runs the specs against the image instead of the build.

### App images

`deploy/app.Dockerfile` builds one app of the workspace (`--build-arg APP=console`) and serves it
with nginx on port 8080, as an unprivileged user and with a read-only filesystem:

```
docker build -f deploy/app.Dockerfile --build-arg APP=console -t opendatahub-console .
```

At start, `entrypoint.sh` runs `opendatahub-render-config`, which writes
`/config.js` and `/robots.txt` from the `OPENDATAHUB_*` variables and stops the container, naming
each variable, when one is missing or invalid. It also renders a Content-Security-Policy into an
nginx include from the same validated values: the app's own files, and the origins of IAM, Keycloak
and the catalog API for `connect-src`, nothing inline apart from the styles of an app's code editor, which carry a nonce (`OPENDATAHUB_STYLE_NONCE`), no framing by others (it frames only itself and Keycloak). `robots.txt` disallows everything outside
production, and always when `OPENDATAHUB_INDEXABLE=false` (the image default, `--build-arg
INDEXABLE=true` changes it for discovery). Node 22 is in the image only for that renderer: it is
TypeScript run by Node's type stripping, and rendering at build time instead would lose the
validation of the environment the container actually starts in. nginx serves `index.html` as the
fallback for any router path without a file extension (a missing `favicon.ico` or `foo.js` is a
404), `assets/` and `widgets/` with a one-year `immutable` cache for a file that exists and `no-store`
for a missing one (so a 404 during a rollout is never cached), and `index.html`, `config.js` and `robots.txt`
with `no-cache`. The local compose service runs it read-only, like the cluster.

A rollout mixes releases: a page loaded before it, or an old pod's `index.html`, asks the new pods
for chunks of the old build. So each image also serves, from `/srv/previous/assets`, the own
`assets/` of the images that run in test and in production when it is built (`--build-arg
PREVIOUS_IMAGE=…` and `RELEASED_IMAGE=…`; `frontend-app.yml` passes the app's `unstable` and
`latest` tags, and skips a tag not pushed yet). Only those images' own assets are carried, never what
they carried themselves, so an image holds at most three releases' assets; with neither argument
it carries nothing. To check it by hand, build an image with `--build-arg PREVIOUS_IMAGE=<an older
image of the app>`, run it and request one of the older image's `/assets/` files: 200 with the
immutable header, while a file the older image had itself carried answers 404 with `no-store`.

Deployment is a Helm chart, `deploy/chart/opendatahub-frontend`, with one folder of values per app
(`deploy/chart/console/test.yaml`, `prod.yaml`), the layout of the IAM chart; the values hold public
configuration only; the chart has no defaults for an app, so a values file without the image, the
host or the environment fails to render. `.github/workflows/frontends.yml` checks the workspace
once and then calls `frontend-app.yml` for each app of its matrix (console, discovery, backoffice): the
image on `main` (`ghcr.io/noi-techpark/opendatahub-<app>:<commit>`, built from
`deploy/docker-compose.build.yml` by the organisation's `docker-build-and-push` action and tagged
`unstable`), then the deploy to test (the Scaleway cluster `dev-scw`, namespace `core`, at
`<app>-v2.opendatahub.testingmachine.eu`; the secrets `SCW_DEV_ACCESS_KEY_ID` and
`SCW_DEV_ACCESS_KEY_SECRET`); `prod` promotes the image `main` built for that commit, tags it `latest`
and never builds. Each app goes through that on its own, so one app's image does not hold another's deploy. A
new app is one more entry in the matrix and a folder under `deploy/chart/`. It does nothing until the repository variable `DEPLOY_ENABLED` is `true`.

`OPENDATAHUB_TIMESERIES_API_URL` is the optional origin of the timeseries API (`timeseriesApiUrl`,
https outside local, no path). The console gives it to its chart widget as `apiBase` and searches
stations there, and the Content-Security-Policy lets the page fetch from it; without it the chart is
not offered, so no environment reads another's timeseries API.

`OPENDATAHUB_DATABROWSER_URL` and `OPENDATAHUB_ANALYTICS_URL` are optional origins of those tools
(`databrowserUrl`, `analyticsUrl` of `getConfig()`, https outside local, no path). The console's
table links and pin validation use them; a tool the environment does not name is unknown, and a
pin that needs it is refused, never checked against a guessed production address.

`OPENDATAHUB_TOURS=off|on` switches the guided "What's new" tour of discovery and the console, off by
default, on in local and test, off in production until its steps are checked against production data
(`tours` of `getConfig()`, present only when on). The tour hands over to the Databrowser, so with it on
the container does not start without `OPENDATAHUB_DATABROWSER_URL`. The runner is the design system's
(`createTourRunner`); `@opendatahub/ui-shell` wires it per app (`appTourPlugin`: origins from `appUrls`
and `databrowserUrl`, the address keys `tour`, `step`, `tl`, the app's language and router), mounts its
layer in the shell and puts "What's new" in the header and the console's sidebar footer; each app declares
its own steps in `src/tour/`, their texts are `tour.json` of `@opendatahub/i18n`, and discovery's home shows
the dismissible first-visit prompt.

`OPENDATAHUB_MAP_STYLE_URL` is optional: the style JSON of the base map of an app with a map. It
reaches the app as `mapStyleUrl` of `getConfig()`, which hands it to `configureMap` of the design
system, and its origin is allowed in the app's Content-Security-Policy (`connect-src` and `img-src`,
and blob workers). Two more optional variables, each a comma-separated list of origins, widen the
policy beyond that: `OPENDATAHUB_MAP_URLS` for map tiles, glyphs or sprites on other hosts,
`OPENDATAHUB_CONNECT_URLS` for other origins an app fetches from (discovery reads live feeds of
`https://*.opendatahub.com`) and `OPENDATAHUB_IMG_URLS` for hosts it loads images from (the backoffice's
tool icons). All three are validated alike: an origin, or `*.` in front of a domain of its own.

`OPENDATAHUB_TRUSTED_STORE_WIDGETS` is optional: where this environment's webcomponent store keeps the
reviewed version of each trusted store widget of the console (see the console's _Trusted widgets_
below), as JSON keyed by element tag, `{"odh-map-view": {"id": "<uuid>", "version": "<version tag>",
"scripts": [{"url": "…", "integrity": "sha384-…"}]}}`: 1 to 5 files, https outside local, each with its
SHA-384, on the store's CDN, `OPENDATAHUB_TRUSTED_STORE_CDN_URL` (required with them), under the pin's
uuid and version. Every tag must be one the image lists in `trusted-store-tags.json` (the console's
trusted store widgets; other apps list none), or the container does not start. It reaches the console
as `trustedStoreWidgets` of `getConfig()`, and the console's Content-Security-Policy allows each file
as a script by its whole address, nothing else of the store.

The console's store widgets (`docs/adr/0001-console-store-widgets.md`) are one deployment switch,
`OPENDATAHUB_STORE_WIDGETS=off|on`, off by default and off in production, and behind it each person's
opt-in in the Danger zone of the profile page (see the console's _Store widgets_ below). When on, the container does
not start without `OPENDATAHUB_STORE_WIDGET_ORIGINS` (comma-separated origins their scripts may come
from), `OPENDATAHUB_STORE_API_URL` (the store API that describes a version), `OPENDATAHUB_STORE_WIDGET_HOST`
(the host page, served by the console image: `https://*.<host name>/widget-host`, an origin per store
component, whose frame loads from `<uuid>.<host name>`; or `<origin>/widget-host`, one host shared by
all, in the local environment only; see below) and
`OPENDATAHUB_STORE_URL` (the store's site, for Browse widgets). `OPENDATAHUB_STORE_WIDGET_ISOLATION` is
`frame` (default) or `dom`, which runs the scripts in the console's page and is allowed in the local
environment only. Outside local the host page must give every component its own origin, under a host
name that is neither the console's nor under it. Only then does the frame keep its origin
(`allow-same-origin`, which newer MapLibre maps need for their workers); on a shared host it is opaque.
The console's policy then frames the host page and reads the store API; only `dom` adds the store's
origins to its `script-src`. The renderer also writes the include of `/widget-host/`: a 404 with
`nosniff` while off (and `/widget-host` without the slash is a 404 always), and while on the page with
its own policy (`sandbox allow-scripts`, plus `allow-same-origin` on an origin per component, scripts from `/widget-host/host.js` and the store origins,
narrowed by the page to the confirmed hashes, framed by the console only); a missing file under it is a 404.
When `OPENDATAHUB_STORE_WIDGET_HOST` is on another origin than the console's, the renderer writes a
second nginx server instead, for that host name and, with the wildcard, its subdomains, which serves
`/widget-host/` and answers 404 for everything else, and the console's own `/widget-host/` is a 404; the
chart routes those names to the same service through `ingress.extraHosts`. The host page leaves the network open: store widgets fetch and
load stylesheets, images, fonts and media and open websockets on any https host (and on the store's origins, which locally are http),
because what a widget calls cannot be known in advance and the frame holds no credential; its scripts
stay limited to the confirmed hashes. Test runs it on (`deploy/chart/console/test.yaml`) with the host
page on `*.console-widgets.opendatahub.testingmachine.eu`, production off. That name and its wildcard
are CNAMEs to `proxy.testingmachine.eu` made by hand in the Route53 zone `testingmachine.eu` (not in
terraform, like `console.*`), with their entries in the infrastructure repository's `proxy-test.yml`; the
wildcard's certificate comes from the DNS challenge. It is a sibling of `console.`, not a subdomain:
cookies set for `.console.…` would reach a subdomain (ADR 0001, point 5).

`OPENDATAHUB_STORE_WIDGETS_BLOCKED` is the console's block list, read while the switch is on: a JSON
list of `{"id": "<uuid>"}` (the whole component) or `{"id": "<uuid>", "version": "<tag>"}` (one version),
each with an optional `"reason"` of at most 200 characters, validated at start. A blocked store widget
is never read from the store or run: on a dashboard it is shown disabled with the reason, and its
`/add` link is refused. To block a widget fast, add its entry to the environment's values
(`deploy/chart/console/test.yaml` or `prod.yaml`) and deploy the console; for example
`'[{"id":"cb25f9ff-de41-4d26-8b90-cf233c3a3b11","reason":"Sends the options to a tracker."}]'`. Both
values files set it empty.

Before store widgets are turned on in production, `docs/adr/0002-store-widgets-in-production.md`
(proposed) must be accepted, and the host page needs its host names, `console-widgets.opendatahub.com` and its subdomains
(`*.console-widgets.opendatahub.com` is already in `OPENDATAHUB_STORE_WIDGET_HOST` of
`deploy/chart/console/prod.yaml`): DNS records for both, an entry in the infrastructure repository's
production proxy for both, with a wildcard certificate, that forwards them to the console's ingress, and
both names in `ingress.extraHosts` of the console's production values; the container refuses a host
without the wildcard there. On one origin
with the console a widget that navigates its frame lands on a page of that origin, which the console
then stops talking to but which still runs under the console's host name. Production also needs the
store's descriptor endpoint, `GET /webcomponent/{uuid}/descriptor/{tag}` with a `sha384-…` integrity
per script (today only on the store's `feat/add-to-console` branch), deployed there, and the companion
values `OPENDATAHUB_STORE_WIDGET_ORIGINS`, `OPENDATAHUB_STORE_API_URL` and `OPENDATAHUB_STORE_URL` in
the production values. Once the switch is on, only the
people who opt in in their Danger zone run store widgets.

`OPENDATAHUB_INDEXABLE=true` in the values of
production lets discovery, the only app that is indexed, say so in its `robots.txt`.

Per-environment values (API URLs, Keycloak URL, realm, client, badge, robots) come from
`/config.js`, generated at container start; apps never read `import.meta.env` for them.
`CLAUDE.md` holds the engineering rules.

## Packages

Dependencies run `config <- api <- auth <- identity <- ui-shell <- apps`; lint enforces it.
`CLAUDE.md` describes the layout every package follows.

**`@opendatahub/config`.** An app loads `/config.js` before its bundle and calls `getConfig()` at
startup; a missing or invalid key throws an error that lists every one. URLs are normalised
(`url.origin`), must be https outside `local`, and carry no credentials, query, fragment or dot
segments; realm and client are plain identifiers. The file is rendered from
`OPENDATAHUB_ENVIRONMENT`, `OPENDATAHUB_CATALOG_API_URL`, `OPENDATAHUB_IAM_URL`,
`OPENDATAHUB_KEYCLOAK_URL`, `OPENDATAHUB_KEYCLOAK_REALM`, `OPENDATAHUB_KEYCLOAK_CLIENT_ID`,
`OPENDATAHUB_DISCOVERY_URL`, `OPENDATAHUB_CONSOLE_URL`, `OPENDATAHUB_BACKOFFICE_URL`, `OPENDATAHUB_WEBSITE_URL` (the website of the same environment, which the header's About and the footer link to) and, optional, `OPENDATAHUB_DOCS_URL` (default `https://docs.opendatahub.com`), `OPENDATAHUB_HELP_EMAIL` (default `help@opendatahub.com`, where "Send a request" writes), `OPENDATAHUB_SSO_TIMEOUT_MS` (how long each wait of the single sign-on check takes at most, 500 to 30000; the default is `defaultSsoTimeoutMs` of `@opendatahub/config`), `OPENDATAHUB_COOKIE_DOMAIN` (the domain the two hint cookies are shared on, such as `opendatahub.com`; every app URL must be on it; unset, the cookies are host-only, as locally) and `OPENDATAHUB_MAP_STYLE_URL` by
`opendatahub-render-config [config.js [robots.txt [csp.conf [widget-host.conf [widget-host-server.conf]]]]]` (paths) (`@opendatahub/config/node`; an app image runs it at start and it
refuses to start on a bad environment). In the dev server the `openDataHubConfig()` Vite plugin of
`@opendatahub/config/vite` serves the same file from those variables in `.env.local`. `badge` and
`robots` are derived from the environment. The renderer is TypeScript run by Node's type
stripping (Node 22.18 or later), which Node refuses inside a real `node_modules`: an app image must
run it from a copied source folder, not from an installed package.

**`@opendatahub/api`.** Clients generated from the pinned copies in `packages/api/contracts/`
(`SOURCES.md` records the source commit): `pnpm gen` in `packages/api`, checked by `pnpm gen:check`.
The generator is the package's own installed binary and never fetches anything. The IAM client
(`src/iam/`) is a hand-written stopgap until IAM has an OpenAPI contract.

**`@opendatahub/auth`.** Authorization code with PKCE, tokens in memory only, silent renew,
sign-in that returns to the page, `register()` (the same with Keycloak's registration page, `prompt=create`), sign-out through Keycloak. `@opendatahub/auth` is framework-free
(state is `Readable` values with `get()` and `subscribe()`); `@opendatahub/auth/vue` binds it to
Vue.

```ts
const config = getConfig()
const session = createSession(sessionOptions(config))
app.use(sessionPlugin(session))
await session.checkSso({ announce: true }) // right after mounting; ui-shell's createAppSession().checkSession() does this
```

Route `/auth/callback` to a page built on `useAuthCallback()`, which reports `signed-in`, `left`
(nothing to complete, as when Back leaves Keycloak's login), `failed` (with `failure.code` and
Keycloak's `detail`) or `handed-over` for the page to act on; the prompt shown when a
sign-in ended is built on `useSessionExpired()`. Both pages belong to `ui-shell`. The bearer goes
only to the origins in `apiOrigins` (the catalog API and IAM), compared as `URL.origin`.
`session.fetchFor(apiUrl)` is a `fetch` that adds it under that URL only, its origin (one of those,
or it throws) and its path, resolved by the URL parser and without encoded separators; a redirect of
such a request is an error, and its 401s are retried once after a renewal but never ask the person to
sign in. The console hands it to the trusted elements that declare that API.
`authorizeParams: () => ({ ui_locales: uiLocales(current) })` in the session options adds
parameters to every authorization request (redirect, in-place window, single sign-on check). Only
`ui_locales`, `login_hint`, `kc_idp_hint`, `acr_values` and `max_age` are taken; anything else is
dropped, so the protocol's own parameters cannot be overridden.
`@opendatahub/auth` holds no user-facing text: failures, the prompt's `failure` and the
`notice` carry stable codes (`AuthFailureCode`: `answer-mismatch`, `refused`, `unreachable`,
`ended`, `popup-blocked`, `storage-blocked`, `window-closed`, `unexpected`) that `ui-shell` maps to
`auth.errors.<camelCase code>` and `auth.notices.*` of `@opendatahub/i18n`.
`session.onEnd` runs on sign-out, on failure and when another user signs in over the page, so an
app drops what it loaded for the user that left.

A page arrives without tokens (they live in memory) and does not wait for Keycloak: it is drawn at
once from what the browser remembers, and the check confirms it in the background. `createAppSession(config, { announceUnreachable })` of `@opendatahub/ui-shell` wires
the locale, the session and the identity the same way in every app; each app mounts, then calls its
`checkSession()`. `session.status` is `checking` (a hint says a session is probably alive and
Keycloak has not answered), `signed-in` or `signed-out`. Without a hint a page is `signed-out` from
the start, shows Log in and Register, and switches to signed in if the check finds a session; public
pages never wait for it.

`checkSso()` is Keycloak's `check-sso`: a hidden iframe asks for a code with `prompt=none`, the
static page at `silentPath` (default `/silent-check-sso.html`; the session option and the Vite
plugin `silentCheckPage()` of `@opendatahub/auth/vite`, which writes the page into every app's
build, are the two halves of one contract; the client's redirect URI covers it as `<origin>/*`)
posts its address to the app, and the code is exchanged without the window ever leaving. The iframe
is on `auth.<domain>`, a site of the domain of `<app>.<domain>`, so Keycloak's cookies reach it and
one session serves every app of the domain. Each of its waits, Keycloak's answer in the frame and
the exchange of its code (and, on the callback page, IAM's answer about the person), takes at most
the `ssoTimeoutMs` of the runtime configuration (`OPENDATAHUB_SSO_TIMEOUT_MS`, one value per
environment, with a default in `@opendatahub/config`), which reaches the session as `ssoTimeout`.
Requests to the session's APIs wait until the check has its answer, so a page drawn from a hint
asks for nothing without its token. An app that shows it (the console and the backoffice, not the
public discovery) passes `announceUnreachable`, and an unreachable Keycloak then shows the session's
notice with a "Try again" button. The check does nothing when a session is held, in the sign-in
window or on the callback page while it is about to complete a sign-in (the address carries the
answer to the request stored in the tab), or inside a frame. A sign-out that never reached Keycloak
(Stop, Back, Keycloak down) leaves a marker in the tab with the nonce of that sign-in, and the next
check that finds Keycloak's session still alive ends it there instead of signing the person in again,
unless the hint is by then another sign-in's nonce, which makes the marker stale.

**The hint cookies.** Exactly two, written by `sharedCookies(config)` of `@opendatahub/ui-shell` with
`Path=/`, `SameSite=Lax`, `Secure` on https, not `HttpOnly`, no expiry (they end with the browser, as
Keycloak's cookies do; a person who comes back after closing it sees Log in and then, when the check
finds the session, the signed-in corner) and `Domain=` the `OPENDATAHUB_COOKIE_DOMAIN` of the
environment (`opendatahub.com`; on test `opendatahub.testingmachine.eu`):

- `opendatahub-session`, a random nonce made at each sign-in the person makes. It names nobody. A
  renewal, or a session another app's check finds, keeps it; sign-out, and Keycloak answering that it
  holds no session (or refusing the check), clear it. A value that is not a nonce is no hint.
- `opendatahub-language`, the signed-in person's language prefixed with that nonce, written when IAM's
  answer is adopted and on every switch while signed in, cleared at sign-out, and read only while its
  nonce is the session cookie's, so it is never another sign-in's language.

They hold a nonce and a language, nothing that names anyone. Every subdomain, the store widget
origins included, can read and write them (docs/adr/0002). With the hint, a page's first frame is in
that language (else the anonymous choice, else `navigator.languages`) and draws the signed-in corner
and, on a page that needs a session, the page itself; IAM's answer is adopted when it comes, and the
cookie updated. The person's name is never in a cookie: each app origin keeps it in its own
`localStorage` with the nonce of the sign-in and the subject, shows it in the account corner while
`checking` (and, after a sign-in, until IAM answers, for at most the `ssoTimeoutMs`; the username
stands in only if IAM fails or is later), and believes it only while that nonce is the cookie's.
Only Keycloak's answer that it holds no session drops what was remembered; an unreachable Keycloak
keeps the hint, the language and the name for the next load. Signing out while the hint is still
being checked signs out all the same: the marker in the tab makes the check under way, or the next
load, end Keycloak's session. A language switched meanwhile is the expected person's: saved to IAM as
theirs once they are confirmed and outranking IAM's answer, dropped if nobody comes. Without a hint
the check starts once the page has loaded, so a Keycloak that hangs never holds its load event; with
one it starts at once. Locally (`*.localhost`) browsers refuse a cookie for the domain `localhost`,
so there the cookies are host-only and an app does not see the other's.

The window goes to Keycloak only when the person asks: Log in, Register, Sign in on a page that
needs a session, or Sign out. A page that needs a session shows `SignInRequiredPage` (through
`SignInGate`) to a visitor who is `signed-out`, and the page itself while `checking`; a refused
renewal asks in a window of its own (`signInInPlace`), so a page is never left unasked. The callback
page remains for those sign-ins that leave the window. The image serves the silent page frameable by
its own origin only, and the Content-Security-Policy of every app allows `frame-src` for itself and
Keycloak.

**`@opendatahub/identity`.** What IAM says about the signed-in user, read when first asked for and
dropped when the session ends (sign-out, failure or a change of user): `me` (`/v1/me`), `apps` (`/v1/me/apps`, the tools for the
sidebar) and `access` (`/v1/me/access`, the roles per API client). `hasRole(clientId, role)` reads
the latter, never the Keycloak token. `createIdentity({ session, config })` binds it to the
session; `identityPlugin`, `useMe()`, `useApps()` and `useAccess()` are in
`@opendatahub/identity/vue`.

**`@opendatahub/catalog-ui`.** What the apps share of the catalog, on the generated client of
`@opendatahub/api`. `@opendatahub/catalog-ui` is framework-free and tested: the search state and its
request (`toRequest`, `searchQuerySerializer`: text, category, standard, nature, lifecycle, licence,
access, time coverage, geospatial, drawn shape, box and sort; the URL of the search is a schema in
discovery, see `apps/discovery/README.md`), the shape bounds of a WKT area (the area itself is checked and simplified by the design system's Vue-free shape entry, `opendatahub-vue-design/shape`), text in the
chosen language, formatting, the tool links, the live-feed rule, the schema rows and the problem
errors. `@opendatahub/catalog-ui/vue` has the vue-query composables (`useSearch` with its pages,
`useCollection`, `useDataset`, `useSchema`, `useParts`, `useTools`,
`useLiveFeed`); `app.use(catalogPlugin(createCatalogClient(config)))` installs them. The search is
read anonymously.

The changelog (catalog ADR 0050) is shared the same way. The core has the subject keys (`subjectKey`,
`parseSubjectKey`, `type:id`), the filters and their request (`changelogQuery`), the address of discovery's
changelog (`changelogUrl`, `changelogListPath`, `changelogEntryPath`, declared here because the console widget and
the element link to it), when an entry takes effect (`effectiveOf`), local times with the UTC time for the tooltip
(`localDate`, `localDateTime`, `groupByMonth`) and the subject picker's records (`loadSubjectOptions`, one list per
type, a failed type left `unavailable`; `subjectLabels`, `name · type` with the id where two read alike;
`resolveSubject`). An entry's body
is sanitised with the provider profile allowlist (`sanitizeProfile`), not a copy of it.
`@opendatahub/catalog-ui/vue/changelog` has the components discovery, the console widget and the element render alike:
`ChangelogRow` (the dense row of discovery's list and the backoffice preview), `ChangelogCompactItem` and
`ChangelogFeed` (a short feed with its loading, error and empty states), `ChangelogTags`, `ChangelogTime`,
`ChangelogEffective`, `ChangelogBody`, `ChangelogFieldChanges`, `ChangelogSubjectLinks`, and the one subject picker of
discovery, the console widget and the backoffice, `ChangelogSubjectPicker` over `useSubjectRegistry`, which resolves
text typed before the registry loaded and takes a typed id of a type whose list is unavailable; their text is the `changelog`
area of `@opendatahub/i18n`, read by language without vue-i18n. Where they link is provided once
(`provideChangelogLinks(discoveryLinks(origin))`; inside discovery the default, relative paths). `useChangelogFeed`
reads a feed without vue-query, for the console widget and the element; `useChangelog` and `useChangelogEntry` of
`@opendatahub/catalog-ui/vue` are the vue-query ones. An app that renders them lists
`packages/catalog-ui/src/vue/**/*.{ts,vue}` in its Tailwind `content`.

**`@opendatahub/pin`.** A leaf, framework-free: the contract of the link a tool puts behind its
"Pin to dashboard" button, `<console>/pin#v=1&tool=&kind=&payload=`. The parameters are in the fragment,
which no server or proxy sees, so URL limits do not apply; `pinParams(url)` reads them, or the query of
a link made before they moved there. `pinLink(consoleUrl, tool, kind, payload)` builds it, typed by
tool and kind (`databrowser`: `table-view`, `custom-view`, `chart`; `analytics`: `chart`; `catalog`:
`map`), and returns `undefined` when the encoded payload would pass `MAX_PAYLOAD_CHARS` (65536), a cap
that only keeps huge blobs out of a dashboard. `contract/pin-links.json` holds the links the package
builds for a few payloads; the Databrowser keeps a copy and tests its own encoder against it.
`encodePayload` and `decodePayload` are the UTF-8 JSON in base64url the link carries. The Databrowser's
chart pin is `{ title?, range: { preset: '24h' | '3d' | '5d' } | { from, to }, series: [{ dataset,
stationType, station, dataType, period? }] }` (ISO 8601 for `from` and `to`); `chartProblem(payload)` names what
is wrong with one, and the console words it before it shows anything. Discovery's
collection page uses it for "Pin map to my dashboard"; a tool adds the dependency and calls
`pinLink(config.appUrls.console, ...)`.

**`@opendatahub/widgets`.** A leaf: the dashboard's widgets that are custom elements, each built to
one ES module with no imports (`odh-timeseries-chart`, which draws the design system's `SeriesChart` from a Vue
app in its shadow root, in `src/vue/`), their option schemas and `catalogue.json`,
which pins each built file by SHA-384. `./core` holds what a host needs without an
element: the schemas, `normalizeOptions`, the URL builders and stations, `linkUrl` and the
`nativeSchemas` of the console's own widgets; `./tokens` puts the design tokens a page left unset into an
element's shadow root, for the chart and for `odh-map-view`. The map widget is not one of them: `odh-map-view` is
`apps/map-element`, which the console loads from the webcomponent store. `build` writes `dist/` and
recomputes the catalogue; `catalogue:check` fails when a built file no longer matches it. Its files
carry REUSE headers and its own `REUSE.toml`, as map-element's do.

**The dashboard** (`apps/console`, `src/dashboard`, `views/OverviewView.vue`, `composables/use-pin-link.ts`). The
console's overview is a grid of widgets that a person arranges, configures and fills from other
tools. Its decisions are listed below.

- _Document._ One JSON value in IAM user data, `console.dashboard`, read with
  `GET /v1/me/data/console.dashboard` and written with `PUT`. No document means the person never
  customised: the standard dashboard is shown, role-aware, and nothing is written until the first
  Save. An empty document stays empty. Concurrent writes are told apart by IAM's `ETag` of the
  namespace: a read keeps it, Save sends `If-Match` (`If-None-Match: *` for the first), and a 412 is
  the "changed somewhere else" state. `parseDocument` takes the stored value as untrusted data:
  options are corrected against the widget's schema (hidden options never stored), cells are
  clamped to the grid and the widget's limits (a cell that is not believable, such as a row of 10^12, is
  placed again), the layouts not arranged by hand are derived again from `lg`, a widget the catalogue no
  longer lists is kept and shown as unavailable, and the old Databrowser links widget (a list of
  buttons) is read as one link widget per button in the place it had (`migrate.ts`; a title the person
  gave it is kept, on the link or as a section title over several; nothing is written until Save;
  up to 8 links per old widget can take a dashboard past 24 widgets, which is then read in full and
  cannot be saved until trimmed). The same goes for a `console.databrowser-link`, the link this widget
  was before it could lead anywhere: it becomes a `console.link` to the address of its table, built
  with the environment's Databrowser address. A document of another schema is shown as read-only and
  never offered for replacement; a damaged one offers to start again; one over 24 widgets is read in
  full and cannot be saved until it is trimmed.
- _Layout._ `lg` 12 columns from 900 px of the grid's own width, `md` 6 from 560, `xs` 2; row height
  72 px. The layout maths (`layout.ts`) is ours and tested; `grid-layout-plus` only draws and drags.
  The keyboard path is `WidgetFrame`'s handle (Enter picks up, arrows move, Shift and arrows resize,
  Enter or Escape drops, the position is read out); a phone edits with `ReorderList`. A manifest's
  `narrow` hint gives a widget a taller frame or the full width where the grid is narrow.
- _Widgets._ There are two kinds: trusted widgets, which run in the console's page and are listed in
  one registration (below), and every other widget of the webcomponent store, which is untrusted and
  runs in a sandboxed frame (_Store widgets_). `src/dashboard/catalogue.generated.json` holds what the
  registration reads of the built widgets: the files, hashes and options of `@opendatahub/widgets`
  (`packages/widgets/catalogue.json`) and the options schema of each store element this repository
  publishes (the map's, from `apps/map-element`), generated by
  `pnpm --filter @opendatahub/console run catalogue`, which also copies the built files to
  `public/widgets/<tag>@<version>.js` (not committed). `catalogue:check` (in `make check`) recomputes
  the SHA-384 of every built file and fails if the generated list or a served file differs, or if a
  published `tag@version` changed. A widget with `source: console` is a Vue component of the console
  (`console.tokens`, the changelog, the layout widgets below and the sample widgets), dispatched by the
  registration map `components/dashboard/console-widgets.ts`. The sample widgets (`console.sample.*`,
  declared in `src/dashboard/sample-widgets.ts` with `sample: true`) show deterministic example data from
  `src/dashboard/example-data.ts`, because the usage and statistics APIs behind them do not exist yet; the
  grid frame draws an Example data tag on each of them. Wiring a widget to its API removes its flag.
  My tools is no widget: the tools are links of the side menu, and a stored `console.tools` is dropped on read. A manifest's `requiredRole` is `<client id>:<role>` from `/v1/me/access`; a widget
  behind a role is neither offered nor loaded for someone without it, and a placed one shows
  "You no longer have access" with a request link. The widgets read the catalog API
  (`<catalog>/v1`, tiles through the edge) and the public timeseries API
  (`OPENDATAHUB_CONNECT_URLS=https://mobility.api.opendatahub.com`, anonymous callers get at most five
  days at a time); the console sets their addresses and the map style as embedder options, which no
  document or link can set.
- _Layout widgets and the link._ `console.section-title` (a level 2 heading with an optional line) and
  `console.text` (a short paragraph) are native console widgets, framed `plain` (no border, no title bar)
  and listed in the catalogue's Layout category, first. `console.link` (a title, an optional description
  and one button to any `http:`, `https:` or `mailto:` address) is native too, but framed as a tile like
  the other widgets, with its title in the title bar and no placeholder when the description is empty. It
  is offered as a plain Link, not as a Databrowser widget: a pin from the Databrowser adds it preset
  through the same Add widget rail, with the table's address as its `url`. Their options and limits are
  `nativeSchemas` of `@opendatahub/widgets/core`. What a person types is stored as written, in one language,
  cut at its limit and rendered as text only; the starter words are the one thing translated. The
  standard dashboard (`defaults.ts`, built in the person's language by `useDefaultWidgets`) is My usage,
  My datasets and Discover, each under a section title; its documentation link is `OPENDATAHUB_DOCS_URL`
  and its data request link a `mailto:` to the help address. The migration of older links uses the
  environment's `OPENDATAHUB_DATABROWSER_URL`; without it a table link is left as it was. The edit toolbar is the design
  system's `StickyToolbar`: pinned under the app header, never over it. The catalogue's cards are one
  button each (`CardButton`): the whole card is the target.
- _Changelog._ `console.changelog` (category Updates) is a native widget drawing the shared `ChangelogFeed` of
  `@opendatahub/catalog-ui/vue/changelog`: the newest published entries, read anonymously from the catalog, each
  linking to its page in discovery, and "All changes" to discovery's changelog under the same filters. Its options
  are its prefilters (`nativeSchemas['console.changelog']`): `subjects` (`type:id`, picked by type and name from the
  catalog's collections, datasets, providers, data services and tools and shown as chips), `kinds` and `severities`
  (checkboxes, under Advanced; none ticked shows all) and `limit` (3, 5 or 10). The Configure panel's preview shows
  the feed as the options stand.
- _Adding a widget._ The dashboard is the preview (`composables/use-add-flow.ts`, `AddWidgetRail.vue`).
  Every way a widget arrives goes through `flow.choose(manifest, { options, origin, store })` and the
  one rail: the list of widgets (the toolbar's Add widget, the tile at the end of the grid, or an Add
  here slot in a free area of at least 2 × 2 cells, `placement.ts`, where the widget is fitted), a pin
  from another tool (`use-pin-arrival.ts`) and a link of the webcomponent store once its risk is
  confirmed. The widget is put into the draft at once, below everything or at the slot, scrolled into
  the part of the dashboard the rail leaves free, outlined once (not with reduced motion) and
  announced, and focus goes to the rail's heading. On a wide screen the rail is a column beside the
  dashboard, which narrows (the grid still reads its layout from the width it has without the rail);
  on a narrow one it is a sheet over the lower part. Basics, the first tab, holds Small, Medium and
  Large (`sizes.ts`), the title and the options a widget cannot do without; Advanced holds the exact
  width and height with the arrows that nudge it, the options its schema marks `x-advanced`, and
  About this widget (a pin's facts and the note that pin links are not verified, a store widget's
  component, version, publisher, where it runs and the link's values). Add to dashboard keeps the
  widget in the draft as one undo step and closes the rail; a toast offers Undo while it is the last
  change. Nothing is saved before Save, which also keeps a pending widget. Escape folds a draft into a
  bar that keeps Add to dashboard on screen; Cancel and Close take it out with every step made on it.
  A problem with a pin (damaged link, unknown tool, a role the person lacks, a full or unreadable
  dashboard) is a state of the same rail, with Browse widgets and Close.
- _Trusted widgets._ `src/dashboard/trusted.ts` is the one registration of the widgets the console
  trusts: every widget it offers, and the only ones that run in its page and may get the person's
  token. An entry is one of three kinds. `console`: a Vue component of the console, with its whole
  manifest (title, description, category, sizes, frame, options); it uses the session as the rest of
  the console does. `packaged`: an element of `@opendatahub/widgets` by `tag`, whose file, hash, sizes
  and options come from the generated catalogue. `store`: an element of the webcomponent store by
  `tag`, with its title, description, category, sizes and options schema; the environment pins its
  version in that environment's store (`OPENDATAHUB_TRUSTED_STORE_WIDGETS`: uuid, version tag and
  every file's SHA-384, each file on `OPENDATAHUB_TRUSTED_STORE_CDN_URL` under that uuid and version),
  and the console loads exactly those files in its page, each with `integrity`. A store entry without
  a pin is not offered, and a dashboard that holds one keeps it and says it is unavailable. The build
  writes the tags of the `store` entries to `public/trusted-store-tags.json` (a test keeps it equal to
  the registration), and the image refuses to start on a pin for any other tag. Element entries
  may also declare `narrow`, `requiredRole`, `hidden`, `embedderOptions(config)` (options only the
  console sets, such as the map's `apiBase`), `addressState` and `token`. Every other manifest is derived from the
  registration; the untrusted tier is the one `store` manifest (`storeWidgetManifest`).
- _The token of a trusted element._ An element entry that declares `token: '<api>'` (today
  `catalog`, the catalog API) gets the person's own access for that API through its `fetcher`
  property: the console sets it before the element is placed to the session's `fetchFor(<api url>)`
  (`catalog` is `<catalog>/v1/`, the read API, never the engine under `/orchestrator/`), a `fetch` that
  adds `Authorization: Bearer <the person's current access token>` to requests under that origin and
  path and to nothing else (the path as the URL parser resolves it, and none with an encoded `.`, `/`
  or `\`), makes a redirect of such a request an error, reads the token at each request (the session
  renews it 30 s before it expires) and, on a 401, renews it and sends the request once more; a
  further 401 goes back to the element and never asks the person to sign in. The element never
  handles the token itself and sends everything through `fetcher`; an element built for this contract
  falls back to `fetch` when `fetcher` is unset, as both elements of this repository do. The console
  sets `fetcher` only on an instance of the class its pinned files defined: a tag something else
  defined first, or another class in the registry when the element is made, is refused and shown as
  failed. An entry that declares no `token` gets no `fetcher`, and an untrusted store widget never
  gets one: the frame receives its tag, files and attributes only; a store version whose element
  takes the tag of a trusted widget is refused, and with `dom` isolation such a tag is never loaded
  and the element is placed without `fetcher`. The map declares `catalog`, so it reads the catalog as
  the person, and `addressState: 'map'`, so its view is kept in the dashboard's address.
- _Adding a trusted widget._ A console change, reviewed like any other; the store has no trust
  mark. For a store widget: read the version from the store,
  `curl <store API>/webcomponent/<uuid>/descriptor/<version tag>` (test:
  `https://api.webcomponents.opendatahub.testingmachine.eu`), and take `tagName`, `uuid`, `versionTag`
  and every entry of `scripts` with its `url` and `integrity` (ES modules, `parameter: type='module'`).
  Add a `store` entry to `trusted.ts` with the tag, title, description, category, sizes and its options
  as a JSON schema (`x-hidden` for what only the console sets), and its `token` only when it must call
  an API as the person. Add the pin to `OPENDATAHUB_TRUSTED_STORE_WIDGETS` of each environment that
  should offer it (`deploy/chart/console/test.yaml`, `prod.yaml`), add its tag to
  `public/trusted-store-tags.json`, and add the translations of its
  title and options to the `dashboard` area. Review checklist: the source of that exact version was
  read, and its publisher is known and answerable; `uuid`, version tag and every hash in the pin match
  the descriptor and the files the CDN serves (`openssl dgst -sha384 -binary <file> | openssl base64
-A`); the files are listed whole (no further chunks, no scripts added at run time, no `eval`); the
  hosts it calls are known and none receives the person's data without need; it reads nothing of the
  page outside its own element (storage, cookies, other widgets); a `token` is declared only for the
  API it needs, and its requests go through `fetcher`; it needs no options a link could abuse; a new
  version is a new review and a new pin.
- _Store widgets._ Untrusted components of the webcomponent store are risky and off by default
  (`docs/adr/0001-console-store-widgets.md`). Two switches decide, in one gate (`use-store-gate.ts`):
  the deployment's `OPENDATAHUB_STORE_WIDGETS` first, then the person's opt-in. While the switch is on
  the profile page shows a Danger zone with "Widgets from the webcomponent store", off by default;
  turning it on asks for confirmation (three points, then Turn on), turning it off is immediate, and the choice is IAM user data
  `console.settings` (`{ schema: 1, updatedAt, storeWidgets }`, written with If-Match like the
  dashboard, read again when the page comes back into view), so it follows the person. Until they opt in there is no Browse widgets, the `/add` link
  shows why store widgets are off for this account with a link to the Danger zone that keeps it
  (`/profile?return=<link>#danger-zone`; once they confirm, the console opens the link again), and a
  saved store widget is shown disabled, not read from the store, with the same hint. With the switch
  on, a card at the top of the rail (`StoreBrowseCard.vue`) points to the store: once the person has
  opted in, the toolbar and the card offer Browse widgets (the store, in the same tab); until then the
  card says the store's widgets are off for them and links to the Danger zone. The store's Add to console link,
  `/add?v=1&source=store&id=<uuid>&version=<tag>&options=<base64url JSON of strings>`, opens a
  confirmation (`StoreConfirm.vue`) before the widget is put in: one question, the publisher and
  the consequence in two sentences (louder, with Trust anyway, when the store names no publisher),
  Cancel focused and one button, Trust and continue. The script, its hash, size, origin and the
  link's values are behind More details (`StoreDetails.vue`), closed. Nothing is remembered: every
  add asks again. The rail then opens with the widget in the draft, prefilled. The console reads the version from the store API,
  `GET /webcomponent/{uuid}/descriptor/{versionTag}` (`uuid`, `versionTag`, `title`, `authors`,
  `distSizeTotalKb`, `tagName`, `scripts[]` with `url`, `integrity` and `parameter`, `options[]` as in
  `wcs-manifest.json`), refuses a script without a hash or outside the allowed origins, and stores the
  confirmed hashes with the widget (`type: store`, `store: { id, version, tag, integrity, title }`); a
  version whose files changed is not run. Each runs in a sandboxed iframe of the host page
  `/widget-host/` on its component's own origin (`src/widget-host/`, its own policy, see below), which takes the element's
  attributes and reports its size and links by `postMessage`. Store widgets carry a Risky tag in the
  rail (a button that opens a popover with the consequence and More details) and in the
  confirmation, a Risky chip in their header while customising, and customisation mode has Highlight risky,
  which outlines them, whatever the opt-in. With the switch off there is no Danger
  zone and no Browse widgets, `/add` shows that the console refuses them (the operator's decision),
  and a saved store widget keeps its place but is shown disabled and not loaded.
- _Delivery._ The image serves the files under `/widgets/` with a one-year `immutable` cache, on the
  console's own origin, so `script-src 'self'` holds. The loader adds
  `<script type="module" src integrity crossorigin="anonymous" referrerpolicy="no-referrer">` once per
  tag; the browser refuses a file whose hash differs and the widget shows its error with Try again,
  alone. SRI covers the one file, which is why every widget is a single module without imports. The
  map needs `worker-src blob:` and its style and tile origins, which `OPENDATAHUB_MAP_STYLE_URL` and
  `OPENDATAHUB_MAP_URLS` already name. To move production to a widgets host, serve the same files
  with `Access-Control-Allow-Origin` for the console origins and the same immutable paths, put the
  host in `script-src` of the console's policy, and set `url` in the generated catalogue to the
  host's address (the hash is unchanged); nothing else in the console changes.
- _Pins._ A pin is one more way into the Add widget rail. `/pin` is the dashboard's own route: a new tab asks Keycloak
  once for a session without a page (back at the link signed out when there is none), then is open to
  a signed-out visitor, who sees what is pinned and a Sign in that returns to the same link; signed in, the link is
  read once (`use-pin-link.ts`), the address is cleaned, and once the dashboard has been read the widget is
  put into the draft with `origin` set (`use-pin-arrival.ts`), the rail naming the tool and the kind.
  What the tool's view owns (a table link's address) is shown on Advanced and not edited. Add
  puts the widget in the draft; nothing is saved before Save, and Cancel leaves the dashboard
  alone. A pin is validated against an allowlist (tools,
  kinds), refused over `MAX_PAYLOAD_CHARS` before it is decoded, stripped of hidden options, corrected by
  the widget's schema (what changed is named), and a Databrowser address must be on the Databrowser's
  origin and a table route. The link is not signed: Advanced says so.
- _Text._ Every console text is in the `dashboard` area of `@opendatahub/i18n` (en, it, de). Option
  labels come from `dashboard.options.*` and fall back to the schema's English for a widget the
  console has no translation for. The widgets take the language from their `lang` attribute.

**Discovery** (`apps/discovery`) is iteration 1 of the plan, §5: the search at the root, with its filters, sort
and pagination (`/?q=&category=&standard=&nature=&lifecycle=&license=&access=&geospatial=&from=&to=&shape=&sort=&page=`),
collection (`/collections/:id`) and dataset (`/datasets/:id`, `/schema`, `/sample`, with `/live` redirecting) pages. Texts
are the `discovery` area of `@opendatahub/i18n`. The area filter loads the map only when its dialog
opens.

**`@opendatahub/search-element`** (version 0.1.0). The element `<odh-search>` for the Hugo site, one ES module
(`pnpm --filter @opendatahub/search-element build`, then `dist/odh-search.js`, with `dist/demo.html`). Top to bottom it
shows the hero writings (headline and the count line with the number of collections), the search box with its
Search button, and, when asked, a row of link buttons. Attributes: `discovery-url` (an http or https URL, default
the discovery of the build's environment); `api-url` (the catalog API the count is read from with `GET /v1/collections?pagesize=1`,
default the catalog of the build's environment; when it fails, or the attribute is not an http(s) URL, the count line is
shown without a number); `hide-hero` (boolean, so its presence alone counts, whatever its value: leaves out the headline and the count line); `links` (a JSON array
`[{"label":"Collections","href":"https://…","variant":"primary"}]` of pill buttons under the box, no row without it;
each button is `primary` (filled with the accent) or `secondary` (white, the default); malformed JSON and an href that
is not http(s) or relative are ignored, labels are text); `background-image` (an http(s) or relative address, resolved
against the page, of a picture that covers the band, centred; without it, or with any other scheme, the band is plain) and
`background-overlay` (the strength of the veil of `--odh-search-background` laid over the picture, `0.6` to `1`, default
and floor `0.6`, at which white text keeps 5.7:1 over a white patch, so WCAG AA holds for the default colours whatever the
picture; the band's colour shows while it loads); `q`; `url-prefix`; and the language of its `lang`
attribute or of the page (`en`, `it`, `de`). Fonts are the host's. It looks like the hero of discovery and is restyled
with CSS custom properties set on the element or an ancestor: `--odh-search-background` (`#000`),
`--odh-search-text` (`#fff`), `--odh-search-accent` (the Search button and the focus ring, `#50742f`),
`--odh-search-accent-text` (`#fff`), `--odh-search-accent-hover` (`#3d5a23`), `--odh-search-box-background` (`#fff`),
`--odh-search-box-text` (`#1f2125`), `--odh-search-max-width` (`54rem`, the width of the content column), for the primary buttons `--odh-search-primary-background`, `-text` and `-hover` (the accent colours by default), and for the secondary ones `--odh-search-secondary-background` (`#fff`), `-text` (`#1f2125`), `-border` (`#e3e4e7`) and `-hover` (`#f3f3f3`).
It sends the visitor to `<discovery-url>/?q=`, the search at the root of discovery; the page may take over by cancelling
the `odh-search` event (`detail: { url, q }`). The website loads it from the webcomponent store by its URL and SHA-384 hash.
The defaults are baked in at build time from `apps/search-element/environments.ts`, which declares them for `local`,
`test` and `prod`; the build picks the one `ELEMENT_ENVIRONMENT` names (the environment or `.env.local`;
`elementDefaultsFor` of `@opendatahub/config/node`) and fails without it. The workflow builds `test` for the test store
and `prod` for a tag.
It is a hidden widget of the store (`wcs-manifest.json`, `wcs-logo.png` and its own `REUSE.toml` next to the app;
`build` fails over a size budget, `scripts/size.mjs`); `.github/workflows/search-element.yml` pushes it to the test
store from `main`, tagged with the commit, and to the production store from a tag `search-element-v<version>`, as
`map-element.yml` does for the map. A page with a Content-Security-Policy on `style-src` names its nonce in
`<meta name="csp-nonce" content="…">` before the module loads, and the element's styles carry it; one with a
`connect-src` allows the catalog origin of `api-url`. The language follows `lang` when it changes. Its state is the
registry's `q` (docs/url-state.md of the design system): the element tells the page with `odh-search-state`
(`detail: { q }`) and takes `q` as an attribute, which is how a page with a router mirrors it into its own address. A page
without a router sets `url-prefix` (for example `s.`), and the element then keeps the text in the address as `s.q`,
reads it back on a reload and follows Back; without the attribute it writes nothing.

**`@opendatahub/changelog-element`** (version 0.1.0). The element `<opendatahub-changelog>` for any page, one ES
module with no imports (`pnpm --filter @opendatahub/changelog-element build`, then `dist/opendatahub-changelog.js` and
`dist/demo.html`): a short feed of the published changelog entries about the subjects the page names, the composition
of discovery's collection panel and the console widget, each entry unfolding in place, with "All changes" leading to
discovery's changelog under the same filters. Attributes: `subjects` (`type:id`, space-separated; a collection includes
its datasets), `kinds`, `severity` (space-separated; unknown values are left out), `lang` (`en`, `it`, `de`; else
the page's, else English), `limit` (1 to 20, default 5) and `api-origin` (an http(s) origin, default the catalog of the
build's environment). Vue `defineCustomElement` in a shadow root, styled with the design system's Tailwind preset and
tokens: tokens the page sets on the element or any ancestor recolour it, the others take the design system's values
(`adoptTokens` of `@opendatahub/widgets/tokens`); its styles are a constructable sheet, else a `<style>` with the nonce of
`<meta name="csp-nonce">` (`adoptStyles`). The catalog and discovery of the build come from
`apps/changelog-element/environments.ts` for the environment `ELEMENT_ENVIRONMENT` names (`local`, `test`, `prod`),
and a build without it fails. It is
a hidden widget of the webcomponent store (`wcs-manifest.json`, `wcs-logo.png`, its own `REUSE.toml`; `build` fails over a
size budget, `scripts/size.mjs`); `.github/workflows/changelog-element.yml` pushes it to the test store from `main` and to
the production store from a tag `changelog-element-v<version>`, built for `test` and `prod`. `pnpm --filter @opendatahub/changelog-element test:e2e` runs its
Playwright specs against the built demo page, the catalog answered by the specs.

**`@opendatahub/map-element`.** The element `<odh-map-view>` (version 1.1.0), a Vue `defineCustomElement` over the
design system's `MapView`, built to one ES module with no imports (`pnpm --filter @opendatahub/map-element build`,
then `dist/odh-map-view.js` and `dist/demo.html`). It is published to the webcomponent store as a hidden
widget (`wcs-manifest.json`, written from `src/schema.json` by the build) and the console loads it by the exact
version its environment pins as a trusted store widget (`OPENDATAHUB_TRUSTED_STORE_WIDGETS`: uuid, version tag and
the file with its SHA-384, which also let the console's Content-Security-Policy allow that one file, by its whole
address, as a script). It sends its catalog requests through the `fetcher` the console gives it, with the
person's token. Options, all attributes, a JSON
`config` attribute or the `config` property: `title`, `lng`, `lat`, `zoom`, `layers` (up to ten collection or
dataset ids), `rail` (`open`, `collapsed`, `hidden`), `category`, `detail` (`panel`, `none`), `tools` (allow-list),
`cluster`, `marker`, `attribution`, and for hosts `apiBase`, `catalogSite`, `styleUrl`, `area` (WKT). `lang` sets the
language. The rail lists the catalog's geographic collections with a search; a collection that has readable vehicle feeds
(GTFS-RT VehiclePosition as JSON or protobuf, SIRI VM XML) offers them under it, and a dataset id in `layers` shows its own
live positions or, for a static one, its own map: the map of its collection with only that dataset drawn, standing
under the collection in the rail. So a GTFS network and GTFS-RT vehicles can share one map by naming
`["<collection>.gtfs", "<collection>.gtfs-rt-vehicle-positions-json"]`. A preview with routes (`shapes`, `service_links`)
or stops (`stops`, `stop_places`) is drawn as a layer for each, `<id>/routes` and `<id>/stops`, in
`@opendatahub/catalog-ui` (`entryDeclarations`): the stops carry the stop symbol, each has its own switch, and a
collection or dataset id in `layers` turns on both. Live feeds are read in the browser every 20 s, not
while the tab is hidden, with a backoff after a failure (20, 40, 80 s, at most 5 min), a read that lasts longer than an
interval counted as a failure and a 3 MB cap (catalog ADR 0019); a base map that cannot be loaded is replaced by an
empty one, so the layers are still drawn, and the page is told with an `odh-widget-error` (`code: 'base-map'`). The helper is
`createLivePoller` in `@opendatahub/catalog-ui`. Events (composed): `odh-widget-ready`, `-error`, `-change`, `-navigate`
(cancelable, for the links of the details), `odh-map-select` and `odh-map-state`. The state of the map is the registry's `layers`, `map` and `sel`, and `q` for the
rail's search. `odh-map-state` carries the design system's state of the map (`center`, `zoom`, `bounds`, `selected`,
`layers`, the ids the map draws) and `active`, the ids switched on in the rail, and `query`; `odh-widget-ready` carries the
map's start view (`center`, `zoom`) and `odh-widget-error` the map's error `code`. A page without a router sets `url-prefix` (for example `m.`, read once when the element starts) and the
element keeps the four in the address (`m.layers`, `m.map`, `m.sel`, `m.q`), reads them back on a reload and follows Back;
without the attribute it writes nothing. `mapUrlNames` and `mapUrlFields` from `@opendatahub/catalog-ui` are the
shared definition of the map names. A page with a router sets no prefix and mirrors the events through its own
`useUrlState` (`mapUrlState`, with `onError` fed from `odh-widget-error`), giving the address back through the options
`layers`, `selected`, `query` and `lng`, `lat`, `zoom` (at start) and `element.flyTo({ center, zoom })` (when the view
changes): the console does this, per widget, under the prefix of the widget's id (`<widget id>.layers`, `.map`, `.sel`,
`.q`). CSP of a host: `script-src` the file's whole address,
`worker-src blob:`, `connect-src` the catalog, its tile origin and the live feed hosts, `img-src` `blob:` and the hosts of
the tool icons.

**`@opendatahub/ui-shell`.** The connector between the design system's app shell and the platform.
Everything you see lives in `opendatahub-vue-design` (`SiteShell`, `AccountShell`, `EnvironmentTag`,
`LanguagePicker`, `SessionExpired`, `SaveFailedNotice`, `NotFoundPage`, `ErrorPage`), which holds no
text, no session and no i18n: it takes strings as props, the person as data, and emits events.
`AppShell` has a `layout`: `site` (the default, the public frame of the mockup: navigation,
"opendatahub.com", Log in and Register, or the avatar as the link to the console's profile; the page
is full width and picks its own container) and `account` (the signed-in frame: full-height account
sidebar flush left, passed as `groups`, `currentLabel`, `userSummary`, `laterLabel` and the
`nav-footer` slot; `HelpLinks` fills it with the documentation, the request and the help address from `docsUrl` and `helpEmail`). An anonymous visitor always gets the site frame. An app keeps a page that must
mount once, such as the callback, on `site` for as long as the session may appear under it. In both
frames the header carries the language switch and Sign out, so they stay reachable at every width
(they are in the menu drawer below `lg`). Register opens Keycloak's registration page
(`session.register()`, `prompt=create`). The bell is drawn when there are notifications, which there
are none yet, and "Send a request" is left out until it has a target.
`ui-shell` feeds it translated text (`@opendatahub/i18n`, `shell` area), the environment tag
(`config.badge`: LOCAL, TESTING, none in production, drawn in the header after the wordmark), the
name from `/v1/me` and the handlers for sign-in, sign-out and "Sign in
again". It also owns the error boundary (cleared when `resetKey`, the router's path, changes), the
session's notices, the auth failure codes mapped to messages and `AuthCallbackPage`. A dismissed
session-expired dialog leaves a banner with "Sign in again" until the person signs in or out. A switch
of language that IAM did not accept is announced with a "Try again" button; the page keeps the
language chosen. Tool links that are not `http:` or `https:` are dropped by `@opendatahub/identity`
and again by the design system. The avatar is a menu (Profile, Sign out); Profile leads to the console's profile (`config.appUrls.console`, or the `accountHref` an app gives, which the console passes as its own `/profile`). The connector calls `useLocaleSync`, the wiring
described under `@opendatahub/i18n`. `NotFoundPage` and `ErrorPage` are for the router's catch-all
route and for failures; `AuthCallbackPage` wraps `useAuthCallback()` and replaces the page with where the sign-in was
going, once IAM has answered for the person (it uses `vue-router`, so an app routes
`/auth/callback` to it as it is). `SignInGate` shows `SignInRequiredPage` in place of a page that
needs a session, and shows the page while a hint says one is alive. `createAppSession()` wires an
app's locale, session and identity (see `@opendatahub/auth`). The design
system has no dark tokens yet, so the shell is light only, as the rules ask.

```vue
<AppShell :app-name="t('shell.navigation.console')" :config="config">
  <RouterView />
</AppShell>
```

**`@opendatahub/i18n`.** A leaf: messages in `en` (default and fallback), `it` and `de`, as JSON per
area in `messages/<locale>/<area>.json` (`common`, `auth`, `shell`, `console`, `dashboard`, `discovery`, `backoffice`, `login`; the
`backoffice` area is composed of several files, `backoffice*.json`). The English files are
the schema: `MessageKey` is every path of them, `useMessages().t` accepts only those, and a test
fails when `it` or `de` miss or add a key or change a placeholder. `@opendatahub/i18n` is
framework-free: `createLocale()` picks the locale and sets `<html lang>`, in this order:

1. the signed-in person's IAM preference, handed in from outside with `controller.adopt(locale)`
   once IAM has answered, so `i18n` stays a leaf and imports neither `identity` nor `api`;
2. the choice kept in this browser (`localStorage`, key `opendatahub.locale`): what an anonymous
   visitor chose. A signed-in person's language is kept apart, in the cookie
   `opendatahub-language` that the apps of a domain share (`browserLocaleStorage(undefined, cookie)`;
   what IAM said, or their last switch), so a reload, and an app the person has not opened yet,
   render in it at once, and it is dropped at sign-out. The cookie is owned by the sign-in whose
   nonce it carries, so no subject is tracked, and what it holds stays until IAM answers; without a
   cookie the language lasts as long as the page;
3. `navigator.languages`;
4. English.

The shell (`connectLocale` of `@opendatahub/ui-shell`) keeps the language while a hint says a
session is alive and Keycloak has not answered, releases the controller when it says there is none
(or the hint is gone after a sign-out while it was checked),
and calls `signIn()` as soon as a person's session exists, so the language of the person before never
reaches the next, and `adopt(preference)` when `/v1/me` answers. A `set()` after `signIn()` counts as the signed-in person's switch and wins over an
`adopt()` that arrives later, from a load that began before it; an `adopt()` after `release()`
(sign-out) is ignored too. `release()` drops the account's language, so after sign-out, and for the
next person whose IAM has none, the anonymous choice or the browser's language applies, never the
language of the person before. The shell saves a switch to IAM one request at a time, and after
the one in flight only the latest choice.

`set(locale)` is the person's switch: it is kept in this browser (as the anonymous choice, or for the account when signed in) and, when it changes the
locale, reported through `onChange(locale, { signedIn })`, for the shell to write to IAM
(`PUT /v1/me/preferences`) when `signedIn`. A switch to the language already shown reports
nothing; the settings page calls `persist()` to save a preference IAM does not hold yet. `adopt()`
never calls `onChange`. The tools read the preference from IAM after sign-in (`GET /v1/me`,
`locale`), a switch made while signed in is written back to it (`onChange` of the controller,
wired by the shell), and the private area's settings page edits it. IAM holds the only
language setting of a person: the login theme does not write Keycloak's own `locale` attribute.

The language flows one way: `uiLocales(locale)` is the `ui_locales` value for the sign-in request,
so the Keycloak login page opens in the app's language. Keycloak returns nothing on the callback,
and the login theme has no language links; a direct visit (a password-reset link) falls back to
the browser's `Accept-Language`. `@opendatahub/i18n/vue` binds the core to vue-i18n (Composition
API):

```ts
app.use(createI18nPlugin())
const { t, template } = useMessages() // typed keys
const { current, available, set } = useLocale() // set() is the person's switch
```

`t` fills the `{name}` placeholders of a message and replaces one it is not given with nothing. A
label the design system fills in itself (the map's, the chart's, the filters') goes through
`template(key)` instead (`messageTemplate(locale, key)` outside Vue), which returns the message as
written, placeholders intact. It reads the message as plain text and so is for single-form
messages: a library that picks a plural form itself takes one label per form (`valueOne`,
`valueOther`), which are two messages here, and no message holds a `|` list (a test fails on one).

The `login` area holds the strings the apps share with the Keycloak login theme. `make theme` (or
`pnpm --filter @opendatahub/i18n run export:theme`) writes them, the theme-only strings of
`deploy/keycloak-theme/theme-messages.json` into the theme's
`messages_{en,it,de}.properties`, which are fully generated and never edited by hand (ASCII
output, `\uXXXX` escapes, `'` doubled because Keycloak runs every message through `MessageFormat`;
only `{0}`-style arguments are allowed). `check:theme` fails when the committed files differ from
a fresh export and runs with `make check`.

The Italian and German texts were written without a native speaker (German in the formal "Sie")
and need a review by one before production.

## Licence

The code is AGPL-3.0-or-later; configuration and data files are CC0-1.0; the Source Sans 3 font of the login theme is OFL-1.1. `REUSE.toml` states which applies to which file, the texts are in `LICENSES/`, and `reuse lint` checks it.
