# Contract sources

The files in `contracts/` are fixed copies. Clients and types in `src/generated/` are generated from
them (`pnpm gen`, checked by `pnpm gen:check`). To update a copy, copy the file from its
source repository, record the commit below and regenerate.

| File                        | Source repository     | Path in the source                    | Commit                                     |
| --------------------------- | --------------------- | ------------------------------------- | ------------------------------------------ |
| `catalog.openapi.yaml`      | `opendatahub-catalog` | `contracts/catalog.openapi.yaml`      | `ffac921c2207d6c50ffca3e619d52f8fe8f8c4bb` |
| `orchestrator.openapi.yaml` | `opendatahub-catalog` | `contracts/orchestrator.openapi.yaml` | `ffac921c2207d6c50ffca3e619d52f8fe8f8c4bb` |

IAM has no OpenAPI document yet. `src/iam/` is a hand-written stopgap for its self-service
endpoints (`/v1/me`, `/v1/me/apps`, `/v1/me/access`, `/v1/apis`, `/v1/me/tokens`,
`/v1/me/data/{namespace}`), written from the shape `opendatahub-iam` is moving to. It is replaced by
a generated client when IAM publishes a contract.
