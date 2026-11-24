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
| `packages/i18n`              | messages in en, it and de, locale shared with Keycloak, theme text | here            |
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
`sign-in-required`, `failed` (with `failure.code` and Keycloak's `detail`) or `handed-over` for the
page to act on; the prompt shown when a
sign-in ended is built on `useSessionExpired()`. Both pages belong to `ui-shell`. The bearer goes
only to the origins in `apiOrigins` (the catalog API and IAM), compared as `URL.origin`.
`authorizeParams: () => ({ ui_locales: uiLocales(current) })` in the session options adds
parameters to every authorization request (redirect, in-place window, silent restore). Only
`ui_locales`, `login_hint`, `kc_idp_hint`, `acr_values` and `max_age` are taken; anything else is
dropped, so the protocol's own parameters cannot be overridden.
`@opendatahub/auth` holds no user-facing text: failures, the prompt's `failure` and the
`notice` carry stable codes (`AuthFailureCode`: `answer-mismatch`, `refused`, `unreachable`,
`ended`, `popup-blocked`, `storage-blocked`, `window-closed`, `unexpected`) that `ui-shell` maps to
`auth.errors.<camelCase code>` and `auth.notices.*` of `@opendatahub/i18n`.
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

**`@opendatahub/i18n`.** A leaf: messages in `en` (default and fallback), `it` and `de`, as JSON per
area in `messages/<locale>/<area>.json` (`common`, `auth`, `shell`, `login`). The English files are
the schema: `MessageKey` is every path of them, `useMessages().t` accepts only those, and a test
fails when `it` or `de` miss or add a key or change a placeholder. `@opendatahub/i18n` is
framework-free: `createLocale()` picks the locale and sets `<html lang>`, in this order:

1. the signed-in person's IAM preference, handed in from outside with `controller.adopt(locale)`
   once IAM has answered, so `i18n` stays a leaf and imports neither `identity` nor `api`;
2. the choice cached in this browser (`localStorage`, key `opendatahub.locale`): what an anonymous
   visitor chose, and for a signed-in person the language last shown, so a reload renders in it at
   once and the next login page is asked for it;
3. `navigator.languages`;
4. English.

The shell calls `signIn()` as soon as a session exists and `adopt(preference)` when `/v1/me`
answers. A `set()` after `signIn()` counts as the signed-in person's switch and wins over an
`adopt()` that arrives later, from a load that began before it; an `adopt()` after `release()`
(sign-out) is ignored too. `adopt()` also refreshes the cache, which sign-out keeps.

`set(locale)` is the person's switch: it is cached in this browser and, when it changes the
locale, reported through `onChange(locale, { signedIn })`, for the shell to write to IAM
(`PUT /v1/me/preferences`) when `signedIn`. A switch to the language already shown reports
nothing; the settings page calls `persist()` to save a preference IAM does not hold yet. `adopt()`
never calls `onChange`. The tools read the preference from IAM after sign-in (`GET /v1/me`,
`locale`), a switch made while signed in is written back to it, and the private area's settings
page edits it; the IAM client and this wiring come with `ui-shell` (F5-4). Until then the choice
is per browser and does not travel between discovery, console and backoffice. IAM holds the only
language setting of a person: the login theme does not write Keycloak's own `locale` attribute.

The language flows one way: `uiLocales(locale)` is the `ui_locales` value for the sign-in request,
so the Keycloak login page opens in the app's language. Keycloak returns nothing on the callback,
and the login theme has no language links; a direct visit (a password-reset link) falls back to
the browser's `Accept-Language`. `@opendatahub/i18n/vue` binds the core to vue-i18n (Composition
API):

```ts
app.use(createI18nPlugin())
const { t } = useMessages() // typed keys
const { current, available, set } = useLocale() // set() is the person's switch
```

The `login` area holds the strings the apps share with the Keycloak login theme. `make theme` (or
`pnpm --filter @opendatahub/i18n run export:theme`) writes them, the theme-only strings of
`deploy/keycloak-theme/theme-messages.json` into the theme's
`messages_{en,it,de}.properties`, which are fully generated and never edited by hand (ASCII
output, `\uXXXX` escapes, `'` doubled because Keycloak runs every message through `MessageFormat`;
only `{0}`-style arguments are allowed). `check:theme` fails when the committed files differ from
a fresh export and runs with `make check`.

The Italian and German texts were written without a native speaker (German in the formal "Sie")
and need a review by one before production.
