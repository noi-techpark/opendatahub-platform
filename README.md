# OpenDataHub platform

The OpenDataHub frontends, one pnpm workspace, and the local ecosystem they run in.

| Path                         | Holds                                                              | Status          |
| ---------------------------- | ------------------------------------------------------------------ | --------------- |
| `apps/discovery`             | the public catalog (`discovery.opendatahub.com`)                   | planned, step 6 |
| `apps/console`               | the user's private area (`console.opendatahub.com`)                | planned, step 6 |
| `apps/backoffice`            | the OpenDataHub backoffice (`backoffice.opendatahub.com`)          | planned, step 6 |
| `apps/search-element`        | the catalog search as a webcomponent for the Hugo site             | planned, step 6 |
| `packages/config`            | runtime `config.js`, its validation, environment badge             | here            |
| `packages/api`               | clients and types generated from the catalog's and IAM's contracts | here            |
| `packages/auth`              | OIDC session shared by the apps, framework-free, with Vue bindings | here            |
| `packages/identity`          | the signed-in user, their tools and roles from IAM                 | here            |
| `packages/typescript-config` | shared tsconfig bases                                              | here            |
| `packages/eslint-config`     | shared ESLint configs and the import boundaries between packages   | here            |
| `packages/ui-shell`          | the app frame, callback page and session-expired dialog            | planned, step 5 |
| `packages/i18n`              | messages in en, it and de                                          | planned, step 5 |
| `packages/catalog-ui`        | catalog views and composables shared by the apps                   | planned, step 6 |
| `packages/widgets`           | the dashboard widget library                                       | planned, step 9 |
| `deploy/local/`              | the local ecosystem: Keycloak, IAM, its edge and the front nginx   | here            |

`apps/` is empty for now; the work plan is in
`opendatahub-catalog/docs/workpackages/frontend-integration/plan.md`.
The UI is built on `@odh/design-system` from `opendatahub-design`, which
`package.json` of each app will reference as `file:../opendatahub-design/packages/ui`
until that repository has a remote.

## Requirements

Node 22.18 or later (`.nvmrc`), pnpm (`corepack enable` reads the version from `package.json`), Docker with Compose. Checkouts of `opendatahub-iam` and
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
pnpm install
pnpm lint                 # turbo: ESLint of every package, and of the root and deploy/
pnpm format:check         # pnpm format writes
pnpm typecheck
pnpm test
pnpm gen:check            # the generated API types match the pinned contracts
make check                # all of the above plus the realm test
```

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
`OPENDATAHUB_DISCOVERY_URL`, `OPENDATAHUB_CONSOLE_URL` and `OPENDATAHUB_BACKOFFICE_URL` by
`opendatahub-render-config [path]` (`@opendatahub/config/node`; an app image runs it at start and it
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
sign-in that returns to the page, sign-out through Keycloak. `@opendatahub/auth` is framework-free
(state is `Readable` values with `get()` and `subscribe()`); `@opendatahub/auth/vue` binds it to
Vue.

```ts
const config = getConfig()
const session = createSession(sessionOptions(config))
app.use(sessionPlugin(session))
await session.restore() // true: the page is being left to re-establish the Keycloak session
```

Route `/auth/callback` to a page built on `useAuthCallback()`, which reports `signed-in`,
`sign-in-required`, `failed` or `handed-over` for the page to act on; the prompt shown when a
sign-in ended is built on `useSessionExpired()`. Both pages belong to `ui-shell`. The bearer goes
only to the origins in `apiOrigins` (the catalog API and IAM), compared as `URL.origin`.
`session.onEnd` runs on sign-out, on failure and when another user signs in over the page, so an
app drops what it loaded for the user that left.

Resuming after a reload differs by app. `restore()` resumes only when this tab had a session
(discovery uses it). The console and the backoffice call `resume()` on their protected routes when
the person is not signed in, which gives single sign-on across the subdomains: if Keycloak holds a
session, the person arrives signed in. `resume()` returns false at once when a session is held and
on the callback path, so it can be called on every navigation. When the callback reports
`sign-in-required` (Keycloak had no session), the app calls `signIn()` with the route it was on.

**`@opendatahub/identity`.** What IAM says about the signed-in user, read when first asked for and
dropped when the session ends (sign-out, failure or a change of user): `me` (`/v1/me`), `apps` (`/v1/me/apps`, the tools for the
sidebar) and `access` (`/v1/me/access`, the roles per API client). `hasRole(clientId, role)` reads
the latter, never the Keycloak token. `createIdentity({ session, config })` binds it to the
session; `identityPlugin`, `useMe()`, `useApps()` and `useAccess()` are in
`@opendatahub/identity/vue`.
