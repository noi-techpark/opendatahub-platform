import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/vue-query'
import { computed, ref, watch, type Ref } from 'vue'
import type { CatalogClient } from '@opendatahub/api'
import { isNotFound, result, retryRead } from '../core/index.ts'
import type { Distribution, PartPage } from '../core/index.ts'
import { useCatalogClient } from './client.ts'

export const keys = {
  total: ['datasets', 'total'] as const,
  dataset: (id: string) => ['dataset', id] as const,
  distribution: (id: string) => ['distribution', id] as const,
  schema: (id: string) => ['distribution', id, 'schema'] as const,
  parts: (id: string) => ['distribution', id, 'parts'] as const,
  dataService: (id: string) => ['data-service', id] as const,
  tools: ['tools'] as const,
}

/** The number of datasets in the catalog and how many each facet value holds, from two requests side by side. */
export function useDatasetOverview() {
  const client = useCatalogClient()
  return useQuery({
    queryKey: keys.total,
    queryFn: async ({ signal }) => {
      const [page, facets] = await Promise.all([
        client.GET('/v1/datasets', {
          params: { query: { pagesize: 1 } },
          signal,
        }),
        client.GET('/v1/datasets/facets', { signal }),
      ])
      return { total: result(page).total, facets: result(facets) }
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

/** One data service by id, for a distribution whose dataset does not list it among the services it embeds. */
export function useDataService(id: Ref<string>, enabled: Ref<boolean>) {
  const client = useCatalogClient()
  return useQuery({
    enabled,
    queryKey: computed(() => keys.dataService(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/data-services/{id}', {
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

/** How a distribution read stands: still going, answered or failed. */
export interface DistributionRead {
  id: string
  data: Distribution | undefined
  isPending: boolean
  isError: boolean
}

/**
 * Several distributions, sharing the cache of `useDistribution`. No more than `limit` requests are
 * in flight at once, so a dataset of dozens of distributions does not fan out into dozens of
 * requests; each answer shows as soon as it arrives.
 */
export function useDistributions(ids: Ref<string[]>, limit = 4) {
  const client = useCatalogClient()
  const started = ref(limit)
  const queries = useQueries({
    queries: computed(() =>
      ids.value
        .slice(0, started.value)
        .map((id) => distributionQuery(client, id)),
    ),
  })
  watch(
    queries,
    (results) => {
      started.value = results.filter((query) => !query.isPending).length + limit
    },
    { immediate: true },
  )
  return computed<DistributionRead[]>(() =>
    ids.value.map((id, index) => {
      const query = queries.value[index]
      return {
        id,
        data: query?.data,
        isPending: query === undefined || query.isPending,
        isError: query?.isError ?? false,
      }
    }),
  )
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
            query: { pagenumber: pageParam, pagesize: 50 },
          },
          signal,
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (page: PartPage) =>
      page.pagenumber < page.totalPages ? page.pagenumber + 1 : undefined,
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
