# Local ecosystem

One Keycloak, IAM and an nginx front for every OpenDataHub frontend and API, in compose
(`docker-compose.yml`, project `opendatahub-platform`). Start it from the repository root
with `make up`. Every credential here is a throwaway dev value.

## Hosts

The browser uses `http://<name>.localhost:8800`. The port is fixed: the realm's redirect URIs
and the identity providers' URLs name it.

| Name                                 | Routed to                     | Notes                                                 |
| ------------------------------------ | ----------------------------- | ----------------------------------------------------- |
| `auth`                               | `keycloak:8080`, path `/auth` | admin console login `admin` / `admin`, dev only       |
| `account`                            | `iam:4010`                    | IAM: `/v1/me*`, tokens, account console               |
| `catalog`                            | `edge:4011`                   | answers 502 until the catalog stack is wired (step 3) |
| `discovery`, `console`, `backoffice` | placeholder page              | until the apps exist (step 6)                         |

The `front` service is the only one publishing a host port, `127.0.0.1:8800`.
`server_name` matching ignores the port, so each name works with and without the suffix.

## Browser and containers

- **The browser** always goes through `front`: `auth.localhost`, `account.localhost`, and so on.
- **Containers** use the service names on the network `opendatahub-local`: `keycloak:8080`,
  `iam:4010`, `edge:4011`, `postgres:5432`. IAM reaches Keycloak at `http://keycloak:8080/auth`.
- **The `*.localhost` names also resolve inside the network**: `front` carries them as network
  aliases and listens on 8800 there too. Keycloak's identity providers use them for the
  back-channel calls (token, user info, keys) to the `idp-dev` realm, so issuer and URLs are one
  name.
- **The catalog stack** joins `opendatahub-local` later and is then reachable by its own service
  names from here, and through `catalog.localhost` from the browser.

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

## Layout

- `postgres/init.sql`: creates the two databases.
- `edge/nginx.conf`: the edge nginx. It is where IAM's `auth_request` hook is applied to the catalog
  API once the catalog is configured in IAM.
- `front/nginx.conf`, `front/placeholder.html`: the Host routing and the "app not built yet" page.
