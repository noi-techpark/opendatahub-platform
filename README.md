# OpenDataHub platform

The OpenDataHub frontends, one npm workspace, and the local ecosystem they run in.

| Path                  | Holds                                                              | Status          |
| --------------------- | ------------------------------------------------------------------ | --------------- |
| `apps/discovery`      | the public catalog (`discovery.opendatahub.com`)                   | planned, step 6 |
| `apps/console`        | the user's private area (`console.opendatahub.com`)                | planned, step 6 |
| `apps/backoffice`     | the OpenDataHub backoffice (`backoffice.opendatahub.com`)          | planned, step 6 |
| `apps/search-element` | the catalog search as a webcomponent for the Hugo site             | planned, step 6 |
| `packages/config`     | runtime `config.js`, its validation, environment badge             | planned, step 5 |
| `packages/auth`       | OIDC session library shared by the apps                            | planned, step 5 |
| `packages/api`        | clients and types generated from the catalog's and IAM's contracts | planned, step 5 |
| `packages/catalog-ui` | catalog views and composables shared by the apps                   | planned, step 6 |
| `packages/widgets`    | the dashboard widget library                                       | planned, step 9 |
| `deploy/local/`       | the local ecosystem: Keycloak, IAM, its edge and the front nginx   | here            |

`apps/` and `packages/` are empty for now; the work plan is in
`opendatahub-catalog/docs/workpackages/frontend-integration/plan.md`.
The UI is built on `@odh/design-system` from `opendatahub-design`, which
`package.json` of each app will reference as `file:../opendatahub-design/packages/ui`
until that repository has a remote.

## Requirements

Node 22 (`.nvmrc`), npm, Docker with Compose. Checkouts of `opendatahub-iam` and
`opendatahub-design` next to this repository (`IAM_SRC` overrides the IAM path).

## Run the local ecosystem

```
make up       # Keycloak, its Postgres, IAM, the edge and the front nginx
make down     # stop, keep the data
make reset    # stop, delete the data, start again
make logs
```

The only host port is `127.0.0.1:8800`, fixed: the realm's redirect URIs name it. Browsers resolve
`*.localhost` to the loopback address, so no `/etc/hosts` entries are needed.
`deploy/local/README.md` explains the routing and how containers reach each other.

| Host                             | Serves                                                                    |
| -------------------------------- | ------------------------------------------------------------------------- |
| http://auth.localhost:8800/auth  | Keycloak, realm `noi` (admin console: `admin` / `admin`, dev only)        |
| http://account.localhost:8800    | IAM and its account console                                               |
| http://catalog.localhost:8800    | the catalog API through the edge (answers 502 until the catalog is wired) |
| http://discovery.localhost:8800  | the public catalog (placeholder until its app exists)                     |
| http://console.localhost:8800    | the user's private area (placeholder)                                     |
| http://backoffice.localhost:8800 | the backoffice (placeholder)                                              |

### Personas

Every local user, its dev password and roles, and every client are listed in
[`deploy/local/keycloak/README.md`](deploy/local/keycloak/README.md).

## Develop

```
npm install
npm run lint
npm run format:check      # npm run format writes
npm run typecheck
make check                # all of the above plus the realm test
```

Per-environment values (API URLs, Keycloak URL, realm, client, badge, robots) come from
`/config.js`, generated at container start; apps never read `import.meta.env` for them.
`CLAUDE.md` holds the engineering rules.
