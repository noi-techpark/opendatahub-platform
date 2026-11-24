import { computed, type Ref } from 'vue'
import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/vue-query'
import { catalog } from '../api/client.ts'
import { isNotFound, result, retryRead } from '../api/result.ts'
import type { PartPage, TimeseriesPage } from '../api/types.ts'

export const keys = {
  dataset: (id: string) => ['dataset', id] as const,
  distribution: (id: string) => ['distribution', id] as const,
  schema: (id: string) => ['distribution', id, 'schema'] as const,
  parts: (id: string) => ['distribution', id, 'parts'] as const,
  tools: ['tools'] as const,
  dataServices: ['data-services'] as const,
  dataService: (id: string) => ['data-services', id] as const,
  timeseriesList: (q: string) => ['timeseries', 'list', q] as const,
  timeseries: (name: string) => ['timeseries', 'item', name] as const,
}

export async function fetchDistribution(id: string, signal?: AbortSignal) {
  return result(
    await catalog.GET('/v1/distributions/{id}', {
      params: { path: { id } },
      signal,
    }),
  )
}

async function fetchDataset(id: string, signal?: AbortSignal) {
  return result(
    await catalog.GET('/v1/datasets/{id}', {
      params: { path: { id } },
      signal,
    }),
  )
}

export function useDataset(id: Ref<string>, enabled?: Ref<boolean>) {
  return useQuery({
    enabled: enabled ?? true,
    queryKey: computed(() => keys.dataset(id.value)),
    queryFn: ({ signal }) => fetchDataset(id.value, signal),
    retry: retryRead,
  })
}

export function useDatasets(ids: Ref<string[]>) {
  return useQueries({
    queries: computed(() =>
      ids.value.map((id) => ({
        queryKey: keys.dataset(id),
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          fetchDataset(id, signal),
        retry: retryRead,
      })),
    ),
  })
}

export function useDistribution(id: Ref<string>, enabled?: Ref<boolean>) {
  return useQuery({
    enabled: enabled ?? true,
    queryKey: computed(() => keys.distribution(id.value)),
    queryFn: ({ signal }) => fetchDistribution(id.value, signal),
    retry: retryRead,
  })
}

// Open standards declare their spec and answer 404 here, which means "no schema", not an error.
export function useSchema(id: Ref<string>) {
  return useQuery({
    queryKey: computed(() => keys.schema(id.value)),
    queryFn: async ({ signal }) => {
      try {
        return result(
          await catalog.GET('/v1/distributions/{id}/schema', {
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
  return useInfiniteQuery({
    queryKey: computed(() => keys.parts(id.value)),
    queryFn: async ({ pageParam, signal }) =>
      result(
        await catalog.GET('/v1/distributions/{id}/parts', {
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
  return useQuery({
    queryKey: keys.tools,
    queryFn: async ({ signal }) =>
      result(await catalog.GET('/v1/tools', { signal })).items,
    retry: retryRead,
    staleTime: 5 * 60_000,
  })
}

export function useDataServices() {
  return useQuery({
    queryKey: keys.dataServices,
    queryFn: async ({ signal }) =>
      result(await catalog.GET('/v1/data-services', { signal })).items,
    retry: retryRead,
  })
}

export function useTimeseriesList(q: Ref<string>) {
  return useInfiniteQuery({
    queryKey: computed(() => keys.timeseriesList(q.value)),
    queryFn: async ({ pageParam, signal }) =>
      result(
        await catalog.GET('/v1/timeseries', {
          params: {
            query: {
              limit: 50,
              ...(q.value ? { q: q.value } : {}),
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
          signal,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: TimeseriesPage) => page.nextCursor,
    retry: retryRead,
  })
}

export function useTimeseries(name: Ref<string>) {
  return useQuery({
    queryKey: computed(() => keys.timeseries(name.value)),
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/timeseries/{name}', {
          params: { path: { name: name.value } },
          signal,
        }),
      ),
    retry: retryRead,
  })
}
