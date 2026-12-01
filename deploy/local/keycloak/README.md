# Local Keycloak realms

Two realms, imported on first start of the local Keycloak (26.3, under `/auth`, hostname
`http://auth.localhost:8800/auth`):

- `realm-noi-local.json`: realm `noi`, the single realm of the whole local ecosystem. It is IAM's
  dev realm (`opendatahub-iam/keycloak/realm-noi-dev.json`) plus the catalog's clients and roles,
  the three app clients, the databrowser and analytics clients, one user per persona and the three identity
  providers.
- `realm-idp-dev.json`: realm `idp-dev`, a stand-in for the three organisations behind the login
  buttons. `noi` brokers it three times, as "NOI Techpark", "Eurac Research / unibz" and "YANOVIS".

Every password and secret below is a throwaway local value and is committed on purpose. Never reuse
them anywhere else.

## Users

Password equals the username unless stated.

### Realm `noi`

| Username | Password | Roles | Use it for |
|---|---|---|---|
| `user` | `user` | none | a signed-in user with no roles: the console's first-access path, empty tool list, no backoffice access |
| `editor` | `editor` | `opendatahub-catalog`: `catalog-editor` | catalog human writes (registrations, owned fields) and admin reads |
| `pipeline-viewer` | `pipeline-viewer` | `opendatahub-catalog`: `pipeline-viewer` | read-only Pipelines area |
| `pipeline-operator` | `pipeline-operator` | `opendatahub-catalog`: `pipeline-operator` (includes viewer) | start, retry, cancel, pause runs |
| `pipeline-author` | `pipeline-author` | `opendatahub-catalog`: `pipeline-author` (includes operator, viewer), `catalog-editor` | edit flows, scripts, bindings; also writes to the catalog |
| `iam-admin` | `iam-admin` | `odh-iam`: `iam-admin` | IAM operator routes (users, access requests) |
| `anna` | `anna` | `odh-mobility-v2`: `BDP_A22`, `BDP_BLC`, `ODH_ROLE_PREMIUM`; `odh-api-core`: `EventNOIManager`, `ArticleNOIManager`, `IDM`; `opendatahub-parking-control-tower`: `operator`, `origin:A22`, `origin:STA` | a user with several tools and data tiers (IAM's own dev user, unchanged) |
| `walter` | `walter` | `odh-mobility-v2`: `BDP_ADMIN`; `odh-api-core`: `DataWriter`; `realm-management`: `view-users`; `odh-iam`: `iam-admin` | an IAM administrator with provider roles (IAM's own dev user, unchanged) |
| `bob` | `bob` | none | IAM's own dev user without roles, unchanged |
| `service-account-odh-iam` | none | `realm-management`: `view-users`, `manage-users`, `view-clients`, `view-authorization` | IAM's own service account (client `odh-iam`); `manage-users` is for the account changes of the console's Profile page |
| `service-account-odh-tourism-api` | none | `odh-tourism-api`: `uma_protection` | the tourism API's service account |
| `service-account-catalogctl-ci` | none | `opendatahub-catalog`: `pipeline-author` | machine writes to the engine (client `catalogctl-ci`) |
| `service-account-opendatahub-catalog-pipelines`, `-projection` | none | `opendatahub-catalog`: `catalog-automation` | the catalog's pipeline writers: automation writes and admin reads |
| `service-account-opendatahub-catalog-orchestrator` | none | none | the orchestrator, which only reads the catalog publicly |
| `service-account-opendatahub-catalog-seed` | none | `opendatahub-catalog`: `catalog-editor`, `pipeline-author` | `make seed` in the catalog: registrations and the engine bundle |

Registration is open, so a user can also sign up through the login page; such a user has no roles.

### Realm `idp-dev` (the organisations)

| Username | Password | Email | Use it for |
|---|---|---|---|
| `noi.user` | `noi.user` | `noi.user@noi.example` | the "NOI Techpark" button |
| `eurac.user` | `eurac.user` | `eurac.user@eurac.example` | the "Eurac Research / unibz" button |
| `yanovis.user` | `yanovis.user` | `yanovis.user@yanovis.example` | the "YANOVIS" button |

A first login through a button creates a role-less user in `noi`.

## Clients

### Realm `noi`

| Client id | Type | Used by |
|---|---|---|
| `opendatahub-discovery` | public, code + PKCE S256, `odh-iam` audience | the discovery app at `discovery.localhost:8800`, dev server `localhost:5181` |
| `opendatahub-console` | public, code + PKCE S256, `odh-iam` audience | the console app at `console.localhost:8800`, dev server `localhost:5182` |
| `opendatahub-backoffice` | public, code + PKCE S256, `odh-iam` audience | the backoffice app at `backoffice.localhost:8800`, dev server `localhost:5183` |
| `it.bz.opendatahub.databrowser` | public, code + PKCE S256 | the Databrowser at `databrowser.localhost:8800`, its dev server at `localhost:3000` or `3001` |
| `odh-mobility-analytics` | public, code + PKCE S256 | the Analytics at `analytics.localhost:8800`, its dev server at `localhost:8999` |
| `opendatahub-catalog` | public, code + PKCE S256; holds the roles `pipeline-viewer`, `pipeline-operator`, `pipeline-author`, `catalog-editor` | the catalog's current SPA (`localhost:8000` and its vite dev server `localhost:5173`, redirect `/admin/auth/callback`) and the audience and role holder of every catalog token |
| `catalogctl` | public, device authorization grant and, locally, the password grant (the only public client with it) | `catalogctl login`, and `make demo` signing in as the local users |
| `catalogctl-ci` | confidential, service account, secret `catalogctl-ci-local-secret` | machine imports of flow bundles |
| `opendatahub-catalog-pipelines`, `-projection`, `-orchestrator`, `-seed` | confidential, service accounts, secrets `<client id>-local-secret` | the catalog's step workers, projection writer, orchestrator and seed job, which get an IAM JWT from `POST /v1/token` |
| `odh-iam` | confidential, service account, secret `odh-iam-dev-secret`, direct access grant on; holds the role `iam-admin` | the IAM service (Keycloak admin reads and user changes, the current-password check, operator role) |
| `odh-iam-ui` | public, code + PKCE S256, `odh-iam` audience | IAM's own web console at `account.localhost:8800` |
| `odh-api-core` | confidential, secret `odh-api-core-dev-secret` | the tourism content API: its tokens and roles |
| `odh-mobility-v2` | bearer only | the mobility and timeseries API: roles only |
| `odh-tourism-api` | confidential, service account, authorization services | the tourism API's resources and `uma_protection` |
| `opendatahub-parking-control-tower` | public, PKCE S256 | the parking control tower: roles `operator`, `admin`, `origin:*` |

Each app client carries a display `name` and a `baseUrl`, which the login theme shows as the "Back to
home" link and the logo's target on every page (it falls back to `https://opendatahub.com` for a client
without one). Pressing it leaves the sign-in unfinished and lands on the app, which renders signed out.
The local values are the app origins at `*.localhost:8800`; the real realms set the same attribute on the
same clients:

| Client id | local | test | prod |
|---|---|---|---|
| `opendatahub-discovery` | `http://discovery.localhost:8800/` | `https://discovery-v2.opendatahub.testingmachine.eu/` | `https://discovery.opendatahub.com/` |
| `opendatahub-console` | `http://console.localhost:8800/` | `https://console-v2.opendatahub.testingmachine.eu/` | `https://console.opendatahub.com/` |
| `opendatahub-backoffice` | `http://backoffice.localhost:8800/` | `https://backoffice-v2.opendatahub.testingmachine.eu/` | `https://backoffice.opendatahub.com/` |

In test the discovery client is `opendatahub-discovery-v2`: the test realm already holds an older
`opendatahub-discovery`. `deploy/chart/discovery/test.yaml` names it.

On a running Keycloak the realm file is not re-imported; set the attribute with
`kcadm.sh update clients/<id> -r noi -s baseUrl=<url>` (log in as in `../README.md`, "Login theme").

Public clients are also reachable from their dev server origins listed above; their post-logout
redirect URIs are `+` (same as the redirect URIs).

### Realm `idp-dev`

| Client id | Type | Used by |
|---|---|---|
| `broker-noi-techpark` | confidential, secret `broker-noi-techpark-local-secret` | the identity provider `noi-techpark` of `noi` |
| `broker-eurac-unibz` | confidential, secret `broker-eurac-unibz-local-secret` | the identity provider `eurac-unibz` of `noi` |
| `broker-yanovis` | confidential, secret `broker-yanovis-local-secret` | the identity provider `yanovis` of `noi` |

Redirect URIs are `http://auth.localhost:8800/auth/realms/noi/broker/<alias>/endpoint`.

## Identity providers of `noi`

In login order: `noi-techpark` "NOI Techpark", `eurac-unibz` "Eurac Research / unibz", `yanovis`
"YANOVIS". The browser goes to `http://auth.localhost:8800/auth/realms/idp-dev/...`. Keycloak's
back-channel calls (token, user info, JWKS) use the same address, which resolves inside the network
through the front's aliases, so issuer and endpoints share one name. Sync mode is import,
email is trusted, signatures are checked against the JWKS.

## Realm settings

Mail goes to the stack's Mailpit (`smtpServer` of the realm file, inbox at `http://mail.localhost:8800`). Registration, password reset, login with email and remember me are on. Languages are `en` (default),
`it` and `de`. Duplicate emails are not allowed, which login with email requires. The login theme is
`opendatahub` (`deploy/keycloak-theme/`).
