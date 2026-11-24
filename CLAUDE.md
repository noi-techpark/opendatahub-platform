# OpenDataHub platform — engineering rules

This file binds every contributor: the orchestrator, every implementing agent (Claude or Codex,
which reads it as `AGENTS.md`), and humans. When this file and your task brief disagree, ask the
orchestrator; do not guess.

- **What we build and why:** `opendatahub-catalog/docs/workpackages/frontend-integration/`
  (`analysis.md` holds the decisions, `plan.md` the steps and tasks `F<step>-<n>`).
- **What this repository is:** the OpenDataHub frontends as one npm workspace, and the local
  ecosystem they run in (`deploy/local/`). The APIs live in `opendatahub-catalog` and
  `opendatahub-iam`; the design system in `opendatahub-design`. Do not edit those from here.

---

## 1. Non-negotiable rules

1. **Apps are thin.** No business logic in components: projection, search ranking, what is public and
   what a user may do come from the APIs (`/v1/me` for roles and tools).
2. **One design system.** UI is built from `@odh/design-system`, depended on as
   `file:../opendatahub-design/packages/ui` until `opendatahub-design` has a remote (then a pinned
   release tarball, without code changes). No second set of tokens, fonts, icons or form kits.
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
9. Write **OpenDataHub** in full in prose, never "ODH"; identifiers use `opendatahub-`.

If a task seems to require breaking one of these, stop and report back.

---

## 2. Layout

```
CLAUDE.md  AGENTS.md -> CLAUDE.md  README.md  Makefile
package.json  tsconfig.base.json  eslint.config.js  .prettierrc.json  .editorconfig  .nvmrc
packages/api          clients and types generated from the catalog's and IAM's contracts
packages/auth         OIDC session library for every app
packages/config       runtime config.js, validation, badge and robots
packages/catalog-ui   catalog views and composables shared by the apps
packages/widgets      the dashboard widget library
apps/discovery        the public catalog
apps/console          the user's private area
apps/backoffice       the OpenDataHub backoffice
apps/search-element   the search webcomponent for the Hugo site
deploy/local/         the local ecosystem (compose, Keycloak realms, edge, front nginx)
scripts/              workspace helpers
```

Packages and apps are added by the steps of the plan; the folders may not exist yet. Apps depend on
packages, never the reverse and never on each other. Shared code goes into a package. No `util`
packages, no import cycles.

---

## 3. Conventions

- Vue 3 + Vite + TypeScript (`strict`, from `tsconfig.base.json`) + Tailwind 3, vue-router,
  @tanstack/vue-query, openapi-fetch with generated types.
- Composables for data access (`useDataset`, `useSearch`, ...); components stay presentational.
- Accessibility: semantic elements, labels on inputs, keyboard-usable controls. Light theme only in
  this work package.
- Code is written for reading: one statement per line, no packing several declarations or a whole
  template onto one line. Functions stay short enough to read in one screen.
- Dependencies are pinned in `package-lock.json`. Add one only when the platform or an existing one
  cannot do it, and justify it in your report.
- Tests: vitest next to the code, no network, recorded samples; Playwright against the local
  ecosystem. A bug fix comes with the test that would have caught it.
- `npm run lint` (ESLint), `npm run format:check` (Prettier), `npm run typecheck` and `npm run test`
  must pass; run `npm run format` before finishing. `make check` runs them with the realm test.
- Node major is in `.nvmrc`.

### Comments, naming, docs

- Comments only when they carry meaning: why this approach, which invariant holds, which edge case
  forced the branch. Never restate code, never narrate steps, never announce sections.
- No changelog comments (`// changed`, `// was:`, `// added for`), no dated notes, no stacked old
  comments. History lives in git. A stale comment is worse than none.
- Names follow the domain vocabulary of the catalog (dataset, distribution, provider, data service,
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
