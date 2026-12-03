import { computed, type Ref } from 'vue'
import { useQueries, useQuery } from '@tanstack/vue-query'
import { catalog } from '../api/client.ts'
import { isNotFound, result, retryRead } from '../api/result.ts'

export const keys = {
  collection: (id: string) => ['collection', id] as const,
  dataset: (id: string) => ['dataset', id] as const,
  schema: (id: string) => ['dataset', id, 'schema'] as const,
  tools: ['tools'] as const,
  providers: ['providers'] as const,
  provider: (id: string) => ['providers', id] as const,
  dataServices: ['data-services'] as const,
  dataService: (id: string) => ['data-services', id] as const,
  timeseries: (name: string) => ['timeseries', 'item', name] as const,
}

export async function fetchDataset(id: string, signal?: AbortSignal) {
  return result(
    await catalog.GET('/v1/datasets/{id}', {
      params: { path: { id } },
      signal,
    }),
  )
}

async function fetchCollection(id: string, signal?: AbortSignal) {
  return result(
    await catalog.GET('/v1/collections/{id}', {
      params: { path: { id } },
      signal,
    }),
  )
}

export function useCollection(id: Ref<string>, enabled?: Ref<boolean>) {
  return useQuery({
    enabled: enabled ?? true,
    queryKey: computed(() => keys.collection(id.value)),
    queryFn: ({ signal }) => fetchCollection(id.value, signal),
    retry: retryRead,
  })
}

export function useCollections(ids: Ref<string[]>) {
  return useQueries({
    queries: computed(() =>
      ids.value.map((id) => ({
        queryKey: keys.collection(id),
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          fetchCollection(id, signal),
        retry: retryRead,
      })),
    ),
  })
}

export function useDataset(id: Ref<string>, enabled?: Ref<boolean>) {
  return useQuery({
    enabled: enabled ?? true,
    queryKey: computed(() => keys.dataset(id.value)),
    queryFn: ({ signal }) => fetchDataset(id.value, signal),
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
          await catalog.GET('/v1/datasets/{id}/schema', {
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

export function useTools() {
  return useQuery({
    queryKey: keys.tools,
    queryFn: async ({ signal }) =>
      result(await catalog.GET('/v1/tools', { signal })).items,
    retry: retryRead,
    staleTime: 5 * 60_000,
  })
}

/** Every registered provider with its counts, without profiles; the registry the editors pick from. */
export function useProviders() {
  return useQuery({
    queryKey: keys.providers,
    queryFn: async ({ signal }) =>
      result(await catalog.GET('/v1/providers', { signal })).items,
    retry: retryRead,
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
