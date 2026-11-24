import createClient from 'openapi-fetch'
import type { AppConfig } from '@opendatahub/config'
import type { components, paths } from '../generated/orchestrator.ts'
import type { ClientOptions } from '../options.ts'

export type { components, paths }
export type OrchestratorSchemas = components['schemas']

/** The engine answers under `/orchestrator/` on the catalog API's origin. */
export function createOrchestratorClient(
  config: Pick<AppConfig, 'catalogApiUrl'>,
  options: ClientOptions = {},
) {
  return createClient<paths>({
    baseUrl: config.catalogApiUrl,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
}

export type OrchestratorClient = ReturnType<typeof createOrchestratorClient>
