# Contract sources

The files in `contracts/` are fixed copies. Clients and types in `src/generated/` are generated from
them (`pnpm gen`, checked by `pnpm gen:check`). To update a copy, copy the file from its
source repository, record the commit below and regenerate.

| File                        | Source repository     | Path in the source                    | Commit                                     |
| --------------------------- | --------------------- | ------------------------------------- | ------------------------------------------ |
| `catalog.openapi.yaml`      | `opendatahub-catalog` | `contracts/catalog.openapi.yaml`      | `f7849d4dad77c3292e78d5b56ce5f77f8fbf257b` |
| `orchestrator.openapi.yaml` | `opendatahub-catalog` | `contracts/orchestrator.openapi.yaml` | `f7849d4dad77c3292e78d5b56ce5f77f8fbf257b` |

IAM has no OpenAPI document yet. `src/iam/` is a hand-written stopgap for its self-service
endpoints (`/v1/me`, `/v1/me/apps`, `/v1/me/access`, `/v1/apis`, `/v1/me/tokens`,
`/v1/me/data/{namespace}`), written from the shape `opendatahub-iam` is moving to. It is replaced by
a generated client when IAM publishes a contract.
