import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import type { CatalogClient } from '@opendatahub/api'
import { isNotFound, result, retryRead } from '../core/index.ts'
import type { PartPage } from '../core/index.ts'
import { useCatalogClient } from './client.ts'

export const keys = {
  total: ['datasets', 'total'] as const,
  dataset: (id: string) => ['dataset', id] as const,
  distribution: (id: string) => ['distribution', id] as const,
  schema: (id: string) => ['distribution', id, 'schema'] as const,
  parts: (id: string) => ['distribution', id, 'parts'] as const,
  tools: ['tools'] as const,
}

/** The number of datasets in the catalog and how many each facet value holds, from one request. */
export function useDatasetOverview() {
  const client = useCatalogClient()
  return useQuery({
    queryKey: keys.total,
    queryFn: async ({ signal }) => {
      const page = result(
        await client.GET('/v1/datasets', {
          params: { query: { limit: 1 } },
          signal,
        }),
      )
      return { total: page.total, facets: page.facets }
    },
    retry: retryRead,
  })
}

export function useDataset(id: Ref<string>, enabled?: Ref<boolean>) {
  const client = useCatalogClient()
  return useQuery({
    enabled: enabled ?? true,
    queryKey: computed(() => keys.dataset(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/datasets/{id}', {
          params: { path: { id: id.value } },
          signal,
        }),
      ),
    retry: retryRead,
  })
}

function distributionQuery(client: CatalogClient, id: string) {
  return {
    queryKey: keys.distribution(id),
    queryFn: async ({ signal }: { signal: AbortSignal }) =>
      result(
        await client.GET('/v1/distributions/{id}', {
          params: { path: { id } },
          signal,
        }),
      ),
    retry: retryRead,
  }
}

export function useDistribution(id: Ref<string>) {
  const client = useCatalogClient()
  return useQuery(computed(() => distributionQuery(client, id.value)))
}

/** Several distributions at once, sharing the cache of `useDistribution`. */
export function useDistributions(ids: Ref<string[]>) {
  const client = useCatalogClient()
  return useQueries({
    queries: computed(() =>
      ids.value.map((id) => distributionQuery(client, id)),
    ),
  })
}

/** Open standards declare their spec and answer 404 here, which means "no schema", not an error. */
export function useSchema(id: Ref<string>) {
  const client = useCatalogClient()
  return useQuery({
    queryKey: computed(() => keys.schema(id.value)),
    queryFn: async ({ signal }) => {
      try {
        return result(
          await client.GET('/v1/distributions/{id}/schema', {
            params: { path: { id: id.value } },
            signal,
          }),
        )
      } catch (error) {
        if (isNotFound(error)) return null
        throw error
      }
    },
    retry: retryRead,
  })
}

export function useParts(id: Ref<string>, enabled: Ref<boolean>) {
  const client = useCatalogClient()
  return useInfiniteQuery({
    queryKey: computed(() => keys.parts(id.value)),
    queryFn: async ({ pageParam, signal }) =>
      result(
        await client.GET('/v1/distributions/{id}/parts', {
          params: {
            path: { id: id.value },
            query: { limit: 50, ...(pageParam ? { cursor: pageParam } : {}) },
          },
          signal,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: PartPage) => page.nextCursor,
    enabled,
    retry: retryRead,
  })
}

export function useTools() {
  const client = useCatalogClient()
  return useQuery({
    queryKey: keys.tools,
    queryFn: async ({ signal }) =>
      result(await client.GET('/v1/tools', { signal })).items,
    retry: retryRead,
    staleTime: 5 * 60_000,
  })
}
