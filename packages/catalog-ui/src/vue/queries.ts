import {
  keepPreviousData,
  useInfiniteQuery,
  useQueries,
  useQuery,
} from '@tanstack/vue-query'
import { computed, ref, watch, type Ref } from 'vue'
import type { CatalogClient } from '@opendatahub/api'
import { isNotFound, result, retryRead } from '../core/index.ts'
import type { Dataset, Distribution, PartPage } from '../core/index.ts'
import { useCatalogClient } from './client.ts'

export const keys = {
  total: ['datasets', 'total'] as const,
  dataset: (id: string) => ['dataset', id] as const,
  distribution: (id: string) => ['distribution', id] as const,
  schema: (id: string) => ['distribution', id, 'schema'] as const,
  parts: (id: string) => ['distribution', id, 'parts'] as const,
  dataService: (id: string) => ['data-service', id] as const,
  provider: (id: string) => ['provider', id] as const,
  providerDatasets: (id: string) => ['provider', id, 'datasets'] as const,
  providerDistributions: (id: string, page: number, size: number) =>
    ['provider', id, 'distributions', page, size] as const,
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

function datasetQuery(client: CatalogClient, id: string) {
  return {
    queryKey: keys.dataset(id),
    queryFn: async ({ signal }: { signal: AbortSignal }) =>
      result(
        await client.GET('/v1/datasets/{id}', {
          params: { path: { id } },
          signal,
        }),
      ),
    retry: retryRead,
  }
}

export function useDataset(id: Ref<string>, enabled?: Ref<boolean>) {
  const client = useCatalogClient()
  return useQuery(
    computed(() => ({
      ...datasetQuery(client, id.value),
      enabled: enabled?.value ?? true,
    })),
  )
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

/** How one read of a list stands: still going, answered or failed. */
export interface Read<T> {
  id: string
  data: T | undefined
  isPending: boolean
  isError: boolean
}

/** How a distribution read stands: still going, answered or failed. */
export type DistributionRead = Read<Distribution>

/**
 * Reads by id, no more than `limit` in flight at once, so a list of dozens does not fan out into
 * dozens of requests; each answer shows as soon as it arrives.
 */
function useThrottledReads<T>(
  ids: Ref<string[]>,
  queryOf: (id: string) => {
    queryKey: readonly unknown[]
    queryFn: (context: { signal: AbortSignal }) => Promise<T>
    retry: typeof retryRead
  },
  limit: number,
) {
  const started = ref(limit)
  const queries = useQueries({
    queries: computed(() => ids.value.slice(0, started.value).map(queryOf)),
  })
  watch(
    queries,
    (results) => {
      started.value = results.filter((query) => !query.isPending).length + limit
    },
    { immediate: true },
  )
  return computed<Read<T>[]>(() =>
    ids.value.map((id, index) => {
      const query = queries.value[index]
      return {
        id,
        data: query?.data as T | undefined,
        isPending: query === undefined || query.isPending,
        isError: query?.isError ?? false,
      }
    }),
  )
}

/** Several distributions, sharing the cache of `useDistribution`. */
export function useDistributions(ids: Ref<string[]>, limit = 4) {
  const client = useCatalogClient()
  return useThrottledReads(ids, (id) => distributionQuery(client, id), limit)
}

/** Several datasets, sharing the cache of `useDataset`, for a list that names the dataset of each row. */
export function useDatasets(ids: Ref<string[]>, limit = 4) {
  const client = useCatalogClient()
  return useThrottledReads<Dataset>(
    ids,
    (id) => datasetQuery(client, id),
    limit,
  )
}

/** A registered provider with its profile and counts. */
export function useProvider(id: Ref<string>) {
  const client = useCatalogClient()
  return useQuery({
    queryKey: computed(() => keys.provider(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/providers/{id}', {
          params: { path: { id: id.value } },
          signal,
        }),
      ),
    retry: retryRead,
  })
}

/**
 * The datasets a provider owns, in one search by the `owner` filter: what a list of its
 * distributions names in a Dataset column. A dataset it only serves as technical provider is not
 * among them.
 */
export function useProviderDatasets(id: Ref<string>) {
  const client = useCatalogClient()
  return useQuery({
    queryKey: computed(() => keys.providerDatasets(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/datasets', {
          params: { query: { owner: [id.value], pagesize: 200 } },
          signal,
        }),
      ).items,
    retry: retryRead,
  })
}

/** One page of the distributions that name a provider, as provider or as technical provider. */
export function useProviderDistributions(
  id: Ref<string>,
  page: Ref<number>,
  size: Ref<number>,
) {
  const client = useCatalogClient()
  return useQuery({
    queryKey: computed(() =>
      keys.providerDistributions(id.value, page.value, size.value),
    ),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/distributions', {
          params: {
            query: {
              provider: [id.value],
              pagenumber: page.value,
              pagesize: size.value,
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    retry: retryRead,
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
