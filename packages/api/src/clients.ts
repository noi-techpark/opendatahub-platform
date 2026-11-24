import type { AppConfig } from '@opendatahub/config'
import { createCatalogClient } from './catalog/index.ts'
import { createIamClient } from './iam/index.ts'
import type { ClientOptions } from './options.ts'
import { createOrchestratorClient } from './orchestrator/index.ts'

/** The three clients of an app, all sending through the same (authenticated) fetch. */
export function createApiClients(
  config: Pick<AppConfig, 'catalogApiUrl' | 'iamUrl'>,
  options: ClientOptions = {},
) {
  return {
    catalog: createCatalogClient(config, options),
    orchestrator: createOrchestratorClient(config, options),
    iam: createIamClient(config, options),
  }
}
