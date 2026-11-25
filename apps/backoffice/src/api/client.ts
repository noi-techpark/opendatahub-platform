import {
  createApiClients,
  type CatalogClient,
  type OrchestratorClient,
} from '@opendatahub/api'
import { config, session } from '../session.ts'

const clients = createApiClients(config, {
  fetch: (input, init) => session.fetch(input, init),
})

export const catalog: CatalogClient = clients.catalog
export const orchestrator: OrchestratorClient = clients.orchestrator
