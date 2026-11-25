import type { CatalogClient } from '@opendatahub/api'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { inject, type InjectionKey, type Plugin } from 'vue'

const clientKey: InjectionKey<CatalogClient> = Symbol('opendatahub-catalog')

/** Installs vue-query and hands the catalog client to the composables of this package. */
export function catalogPlugin(client: CatalogClient): Plugin {
  return {
    install(app) {
      app.use(VueQueryPlugin, {
        queryClientConfig: {
          defaultOptions: {
            queries: { staleTime: 60_000, refetchOnWindowFocus: false },
          },
        },
      })
      app.provide(clientKey, client)
    },
  }
}

export function useCatalogClient(): CatalogClient {
  const client = inject(clientKey, null)
  if (!client) {
    throw new Error(
      'No catalog client: install it with app.use(catalogPlugin(client)).',
    )
  }
  return client
}
