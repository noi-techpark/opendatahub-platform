# Open Data Hub platform — engineering rules

This file binds every contributor: the orchestrator, every implementing agent (Claude or Codex,
which reads it as `AGENTS.md`), and humans. When this file and your task brief disagree, ask the
orchestrator; do not guess.

- **What we build and why:** `opendatahub-catalog/docs/workpackages/frontend-integration/`
  (`analysis.md` holds the decisions, `plan.md` the steps and tasks `F<step>-<n>`).
- **What this repository is:** the Open Data Hub frontends as one pnpm workspace, and the local
  ecosystem they run in (`deploy/local/`). The APIs live in `opendatahub-catalog` and
  `opendatahub-iam`; the design system in `opendatahub-vue-design`. Do not edit those from here.

---

## 1. Non-negotiable rules

1. **Apps are thin.** No business logic in components: projection, search ranking, what is public and
   what a user may do come from the APIs (`/v1/me/access` for roles and `/v1/me/apps` for tools).
2. **One design system.** UI is built from `opendatahub-vue-design`, depended on as one pinned
   release tag (`github:noi-techpark/opendatahub-vue-design#v<version>` in the `catalog:` of
   `pnpm-workspace.yaml`). No second set of tokens, fonts, icons or form kits.
3. **Runtime configuration.** Everything that differs per environment (API URLs, Keycloak URL, realm,
   client, environment name, badge, robots) comes from `/config.js`, generated from env at container
   start and read through `packages/config`. Never `import.meta.env` for per-environment values. One
   image per app serves local, test and prod.
4. **Three environments**: `local` (`*.localhost`), `test` (`*.opendatahub.testingmachine.eu`),
   `prod` (`*.opendatahub.com`). Local and test show a badge and send `noindex`.
5. **Tokens live in memory.** Apps log in with Keycloak (PKCE, public clients
   `opendatahub-discovery`, `opendatahub-console`, `opendatahub-backoffice`) and call APIs with that
   bearer; backends see IAM-signed JWTs, never Keycloak tokens. No token in `localStorage`.
6. **Generated code stays generated.** Clients and types in `packages/api` come from pinned copies of
   the catalog's and IAM's OpenAPI contracts; never hand-edit them, never hand-write a type that a
   contract defines.
7. **No LLM-generated text** in the product.
8. **Local secrets are throwaway.** Every credential in `deploy/local/` is a dev value and says so.
   Real secrets are never committed.
9. Write **Open Data Hub** in full in prose (never "ODH" or "OpenDataHub"); the name stays whole in
   every language, so German rewords instead of hyphenating ("Konto bei Open Data Hub", not
   "Open-Data-Hub-Konto"); identifiers keep `opendatahub-`, `OPENDATAHUB_*` and `@opendatahub/*`
   (catalog ADR 0032).

If a task seems to require breaking one of these, stop and report back.

---

## 2. Workspace layout

```
CLAUDE.md  AGENTS.md -> CLAUDE.md  README.md  Makefile
package.json  pnpm-workspace.yaml  pnpm-lock.yaml  turbo.json  eslint.config.js  .prettierrc.json
packages/typescript-config   shared tsconfig bases: base, library, vue-app, node
packages/eslint-config       shared flat configs: base, vue, and the import boundaries
packages/config              runtime config.js, validation, badge and robots
packages/api                 clients and types generated from the catalog's and IAM's contracts
packages/auth                OIDC session: framework-free core, Vue bindings under ./vue
packages/identity            /v1/me, /v1/me/apps, /v1/me/access of IAM; roles per API client
packages/ui-shell            connects the design system's app shell (header, menus, pages, dialog) to session, identity and i18n
packages/i18n                messages in en, it, de, locale negotiation shared with Keycloak, the login theme's messages; a leaf
packages/catalog-ui          the catalog's data layer shared by the apps: search state, queries, presentation logic
packages/pin                 the "Pin to dashboard" link contract and builder; a leaf
packages/widgets             the dashboard's widgets as custom elements, their schemas, ./core and catalogue.json; a leaf
apps/console                 the user's private area (the dashboard, profile, credentials and tokens)
apps/discovery               the public catalog
apps/search-element          the catalog search as a webcomponent for the Hugo site
apps/map-element             the map as a webcomponent (odh-map-view), published hidden to the webcomponent store; the console loads it from there
apps/backoffice              the operators' app: the catalog module with the Pipelines area (flows, runs, queues, bindings, scripts)
deploy/local/                the local ecosystem (compose, Keycloak realms, edge, front nginx)
deploy/app.Dockerfile        the image of any app (nginx, /config.js written at start); deploy/app/ holds its nginx
deploy/chart/                the Helm chart opendatahub-frontend and the values of each app
```

### Tooling

- **pnpm workspaces** (`apps/*`, `packages/*`), `packageManager` pinned in the root `package.json`.
  Internal dependencies are `workspace:*`; versions shared by several packages live in the
  `catalog:` of `pnpm-workspace.yaml`. Packages are consumed as TypeScript source: no build step
  for libraries. The one build of a package, `widgets`, makes the standalone element files the
  console serves, not something another package imports.
- **Turborepo** (`turbo.json`) runs `lint`, `typecheck`, `test`, `gen:check` and `build` per
  package with `dependsOn` on the packages below it; the root tasks are `lint:root` (eslint of
  the root and `deploy/`) and `format:check` (Prettier, one root config). `make check` runs them
  and the realm test.
- **Shared config as packages**: a package's `tsconfig.json` extends
  `@opendatahub/typescript-config/<base|library|vue-app|node>.json`, its `eslint.config.js` builds
  on `@opendatahub/eslint-config/<base|vue>` plus `importBoundaries(<name>)`.

### A library

- `package.json`: private, `@opendatahub/<name>`, `exports` lists the public API and nothing else:
  `.` for the framework-free part, subpaths for what is not for every consumer (`./vue`, `./node`,
  `./vite`). Nothing inside `src/` is importable by deep path.
- One concern per module, a folder per concern once it has several files, no file over about 200
  lines (generated code and tests excepted). No `util` packages.
- Tests sit next to the module as `*.test.ts`. Shared test helpers live in the package's `test/`,
  never under `src/`, never exported, imported by tests only.
- Framework-free code (`src/core/` of `auth` and `identity`) imports no Vue; Vue bindings sit in
  `src/vue/`. Browser code (`src/runtime/` of `config`) imports no Node or Vite; those sit in
  `src/node/` and `src/vite/`. Generated code sits alone in `src/generated/`; a hand-written
  stopgap (`api/src/iam/`) is isolated and says so.

### Dependency direction

```
config <- api <- auth <- identity <- ui-shell <- apps        (i18n, pin and widgets: leaves, i18n used by ui-shell and apps, widgets by console and map-element;
                                                              catalog-ui: config, api, i18n and the design system's Vue-free
                                                              opendatahub-vue-design/shape and opendatahub-vue-design/url-state entries, used by apps)
```

A package imports only the ones to its left, through their `exports`. `importBoundaries` in
`@opendatahub/eslint-config/boundaries` enforces it with `no-restricted-imports`, and also bans
deep `src/` and `test/` imports, relative paths into another package, Vue in the framework-free
folders, and Node builtins, `vite` and the `node/` and `vite/` folders in browser code.
An app's `eslint.config.js` uses `appBoundaries()` (every package through its exports, no relative
path into another package or app). Apps depend on packages, never the reverse and never on each other. No import cycles.

### An app

The official `create-vue` structure, nothing else at the top:

```
apps/<name>/
  index.html  vite.config.ts  package.json  tsconfig.json  eslint.config.js
  public/
  src/
    assets/  components/  composables/  router/  stores/ (Pinia)  views/
    App.vue  main.ts
```

Business logic stays out of components; shared code goes into a package.

### User-facing text

Apps and `ui-shell` never hard-code user-facing text: every string is a message of
`@opendatahub/i18n` (`useMessages().t`, typed keys), in en, it and de together. A key belongs to
the area it is used in; the `login` area is shared with the Keycloak theme, whose
`messages_*.properties` are generated (`make theme`), never edited by hand. Design-system
components hold no text of their own: they get it through props and slots.

### Presentation and wiring

What the person sees (the app frame, header, environment tag, user menu, language switch,
session-expired dialog, notices, not-found and error pages) is a presentational component of
`opendatahub-vue-design`: strings as props, data as props, intents as events, no dependency on auth,
IAM, vue-i18n or these packages. `ui-shell` and the apps only connect it: translated text, session,
identity, locale and handlers. A visual change to the frame is made in `opendatahub-vue-design`, not here.

## 3. Conventions

- Vue 3 + Vite + TypeScript (`strict`, from `@opendatahub/typescript-config`) + Tailwind 3, vue-router,
  @tanstack/vue-query, openapi-fetch with generated types.
- Composables for data access (`useCollection`, `useSearch`, ...); components stay presentational.
- Accessibility: semantic elements, labels on inputs, keyboard-usable controls. Light theme only in
  this work package.
- Code is written for reading: one statement per line, no packing several declarations or a whole
  template onto one line. Functions stay short enough to read in one screen.
- Dependencies are pinned in `pnpm-lock.yaml`. Add one only when the platform or an existing one
  cannot do it, and justify it in your report.
- Tests: vitest next to the code, no network, recorded samples; Playwright against the local
  ecosystem. A bug fix comes with the test that would have caught it.
- `pnpm lint` (ESLint), `pnpm format:check` (Prettier), `pnpm typecheck`, `pnpm test` and
  `pnpm gen:check` must pass; run `pnpm format` before finishing. `make check` runs them with the
  realm test.
- Node major is in `.nvmrc`; `engines` asks for 22.18 or later, the first with unflagged type stripping.

### Comments, naming, docs

- Comments only when they carry meaning: why this approach, which invariant holds, which edge case
  forced the branch. Never restate code, never narrate steps, never announce sections.
- No changelog comments (`// changed`, `// was:`, `// added for`), no dated notes, no stacked old
  comments. History lives in git. A stale comment is worse than none.
- Names follow the domain vocabulary of the catalog (collection, dataset, provider, data service,
  schema, fact, tool, pipeline, flow, run); do not invent synonyms.
- `README.md` stays accurate: how to run, what each app and package does.

---

## 4. Local ecosystem

`deploy/local/docker-compose.yml` (project `opendatahub-platform`, network `opendatahub-local`):
`postgres`, `keycloak` (26.3, `/auth`, realms imported from `deploy/local/keycloak/`), `iam` (built
from `IAM_SRC`), `edge` (nginx where IAM's `auth_request` hook is applied once the catalog is wired) and `front` (nginx routing
`*.localhost` by Host). Only `front` publishes a host port, 8800, fixed because the realm names it.

**Parallel work rule:** never bind other fixed host ports. Only the orchestrator runs the stack;
agents validate with `docker compose -f deploy/local/docker-compose.yml config`.

---

## 5. Agent protocol (for implementing agents)

1. Read this file, then the plan sections, ADRs and contracts named in your brief.
2. Work only inside the paths your brief assigns. If you must touch anything else, including another
   repository, stop and report why instead of doing it.
3. Do not commit, push, rebase or change branches. The orchestrator commits each phase.
4. Never weaken the rules in section 1 to make something work.
5. Definition of done, all required: lint, format check, typecheck and tests pass; new behaviour is
   covered by tests; no skipped or commented-out tests; no TODO/FIXME left behind unless your brief
   allows it; real endpoints are never hit by tests.
6. Finish with a report in this shape:
   ```
   ## Done
   <what was built, by path>
   ## Verified
   <exact commands run and their result>
   ## Deviations
   <anything that differs from the brief or the plan, and why>
   ## Open issues
   <what is left, risks, questions for the orchestrator>
   ```

---

## 6. Commits (orchestrator only)

- Never commit without explicit approval. One commit per phase (or per merged task), never pushed.
- Semantic messages: `feat|refactor|fix|chore(<scope>): ...`, for example `feat(deploy): ...`,
  `feat(discovery): ...`. Several entries in one commit when they belong together, one per line.
- Each entry at most 3 sentences or 200 characters: what changed and, when not obvious, why.
- No AI or assistant attribution, no `Co-Authored-By`, no session trailers. Commits carry the human
  author only.
