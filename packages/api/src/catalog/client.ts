import createClient from 'openapi-fetch'
import type { AppConfig } from '@opendatahub/config'
import type { components, paths } from '../generated/catalog.ts'
import type { ClientOptions } from '../options.ts'

export type { components, paths }
export type CatalogSchemas = components['schemas']
export type CatalogPaths = paths

export function createCatalogClient(
  config: Pick<AppConfig, 'catalogApiUrl'>,
  options: ClientOptions = {},
) {
  return createClient<paths>({
    baseUrl: config.catalogApiUrl,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
}

export type CatalogClient = ReturnType<typeof createCatalogClient>
