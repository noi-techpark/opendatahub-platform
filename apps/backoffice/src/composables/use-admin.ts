import { computed, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { catalog } from '../api/client.ts'
import {
  ApiError,
  isNotFound,
  result,
  retryRead,
  succeeded,
} from '../api/result.ts'
import type {
  DataServiceInput,
  CollectionInput,
  DatasetInput,
  ProviderInput,
  ToolInput,
} from '../api/types.ts'
import { keepWithinList } from './use-paging.ts'
import { runActive } from '../components/pipelines/engine.ts'
import type { FlowRun } from './engine-types.ts'
import { keys } from './use-catalog.ts'
import { useFlowRuns, useRunFlow } from './use-engine.ts'

export const adminKeys = {
  collections: (q: string, page: number, pagesize: number) =>
    ['admin', 'collections', q, { page, pagesize }] as const,
  datasets: (collectionId: string, page: number, pagesize: number) =>
    ['admin', 'datasets', collectionId, { page, pagesize }] as const,
  enhancements: (id: string) => ['admin', 'enhancements', id] as const,
  probes: (id: string) => ['admin', 'probes', id] as const,
  projection: (id: string) => ['admin', 'projection', id] as const,
  timeseriesIndex: ['admin', 'timeseries-index'] as const,
  timeseriesCount: ['admin', 'timeseries-index', 'count'] as const,
}

export function useAdminCollections(
  q: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number> = 1,
  pagesize: MaybeRefOrGetter<number> = 50,
) {
  const key = computed(() =>
    adminKeys.collections(toValue(q), toValue(page), toValue(pagesize)),
  )
  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/collections', {
          params: {
            query: {
              ...(toValue(q) ? { q: toValue(q) } : {}),
              pagenumber: toValue(page),
              pagesize: toValue(pagesize),
            },
          },
          signal,
        }),
      ),
    placeholderData: keepWithinList(() => key.value),
    retry: retryRead,
  })
}

export function useAdminDatasets(
  collectionId: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number> = 1,
  pagesize: MaybeRefOrGetter<number> = 50,
) {
  const key = computed(() =>
    adminKeys.datasets(toValue(collectionId), toValue(page), toValue(pagesize)),
  )
  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/datasets', {
          params: {
            query: {
              ...(toValue(collectionId)
                ? { collectionId: toValue(collectionId) }
                : {}),
              pagenumber: toValue(page),
              pagesize: toValue(pagesize),
            },
          },
          signal,
        }),
      ),
    placeholderData: keepWithinList(() => key.value),
    retry: retryRead,
  })
}

export function useEnhancements(id: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => adminKeys.enhancements(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/admin/datasets/{id}/enhancements', {
          params: { path: { id: id.value } },
          signal,
        }),
      ).items,
    enabled,
    retry: retryRead,
  })
}

export function useProbes(id: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => adminKeys.probes(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/admin/datasets/{id}/probes', {
          params: { path: { id: id.value }, query: { limit: 20 } },
          signal,
        }),
      ).items,
    enabled,
    retry: retryRead,
  })
}

// 404 means "never projected yet", which the backoffice shows as a state.
export function useProjectionStatus(id: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => adminKeys.projection(id.value)),
    queryFn: async ({ signal }) => {
      try {
        return result(
          await catalog.GET('/v1/admin/collections/{id}/projection', {
            params: { path: { id: id.value } },
            signal,
          }),
        )
      } catch (error) {
        if (isNotFound(error)) return null
        throw error
      }
    },
    enabled,
    retry: retryRead,
  })
}

export function useSaveCollection() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: CollectionInput }) =>
      result(
        await catalog.PUT('/v1/collections/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: (collection) => {
      client.setQueryData(keys.collection(collection.id), collection)
      return client.invalidateQueries({ queryKey: ['admin', 'collections'] })
    },
  })
}

export function useSaveDataset() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: DatasetInput }) =>
      result(
        await catalog.PUT('/v1/datasets/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: async (dataset) => {
      client.setQueryData(keys.dataset(dataset.id), dataset)
      await client.invalidateQueries({
        queryKey: keys.collection(dataset.collectionId),
      })
      return client.invalidateQueries({ queryKey: ['admin', 'datasets'] })
    },
  })
}

export function useSaveDataService() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: DataServiceInput }) =>
      result(
        await catalog.PUT('/v1/data-services/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.dataServices }),
  })
}

export function useDeleteDataService() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      succeeded(
        await catalog.DELETE('/v1/data-services/{id}', {
          params: { path: { id } },
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.dataServices }),
  })
}

export function useSaveTool() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: ToolInput }) =>
      result(
        await catalog.PUT('/v1/tools/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.tools }),
  })
}

export function useDeleteTool() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      succeeded(
        await catalog.DELETE('/v1/tools/{id}', {
          params: { path: { id } },
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.tools }),
  })
}

export function useProvider(id: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => keys.provider(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/providers/{id}', {
          params: { path: { id: id.value } },
          signal,
        }),
      ),
    enabled,
    retry: retryRead,
  })
}

/** A rename shows in every dataset and collection at once, so their cached reads are stale too. */
function invalidateProviderReaders(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: keys.providers }),
    client.invalidateQueries({ queryKey: ['dataset'] }),
    client.invalidateQueries({ queryKey: ['collection'] }),
    client.invalidateQueries({ queryKey: ['admin'] }),
  ])
}

export function useSaveProvider() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: ProviderInput }) =>
      result(
        await catalog.PUT('/v1/providers/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: (provider) => {
      client.setQueryData(keys.provider(provider.id), provider)
      return invalidateProviderReaders(client)
    },
  })
}

export function useDeleteProvider() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      succeeded(
        await catalog.DELETE('/v1/providers/{id}', {
          params: { path: { id } },
        }),
      ),
    onSuccess: (_, id) => {
      client.removeQueries({ queryKey: keys.provider(id) })
      return client.invalidateQueries({ queryKey: keys.providers })
    },
  })
}

export function useDataService(id: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => keys.dataService(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/data-services/{id}', {
          params: { path: { id: id.value } },
          signal,
        }),
      ),
    enabled,
    retry: retryRead,
  })
}

export function useTimeseriesIndexStatus() {
  return useQuery({
    queryKey: adminKeys.timeseriesIndex,
    queryFn: async ({ signal }) => {
      try {
        return result(await catalog.GET('/v1/admin/timeseries', { signal }))
      } catch (error) {
        if (isNotFound(error)) return null
        throw error
      }
    },
    retry: retryRead,
  })
}

export function useTimeseriesCount() {
  return useQuery({
    queryKey: adminKeys.timeseriesCount,
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/timeseries', {
          params: { query: { pagesize: 1 } },
          signal,
        }),
      ).total,
    retry: retryRead,
  })
}

export type RebuildOutcome =
  | { state: 'queued'; run: FlowRun }
  | { state: 'already-running'; detail: string }

export const timeseriesIndexRuns = {
  flow: 'timeseries-index',
  datasetId: '',
  collectionId: '',
  trigger: '' as const,
  status: [],
  hideDismissed: false,
  since: 'any' as const,
}

// The newest run says whether a build is going on and, when it ends, that the index status is
// stale. The first page has it; on any other page one run is asked for on its own.
export function useNewestTimeseriesIndexRun(
  firstPageRuns: MaybeRefOrGetter<FlowRun[]>,
  page: MaybeRefOrGetter<number>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const client = useQueryClient()
  const elsewhere = useFlowRuns(
    timeseriesIndexRuns,
    () => toValue(enabled) && toValue(page) > 1,
    { pagesize: 1 },
  )
  const newest = computed(() =>
    toValue(page) === 1
      ? toValue(firstPageRuns)[0]
      : elsewhere.data.value?.items[0],
  )
  watch(
    () => newest.value?.status,
    (status, previous) => {
      if (previous && status && status !== previous && !runActive(newest.value))
        void client.invalidateQueries({ queryKey: adminKeys.timeseriesIndex })
    },
  )
  return newest
}

export function useRebuildTimeseriesIndex() {
  const runFlow = useRunFlow()
  return useMutation({
    mutationFn: async (): Promise<RebuildOutcome> => {
      try {
        const run = await runFlow.mutateAsync({
          flow: 'timeseries-index',
          force: false,
        })
        return { state: 'queued', run }
      } catch (error) {
        if (error instanceof ApiError && error.kind === 'run-active')
          return { state: 'already-running', detail: error.message }
        throw error
      }
    },
  })
}
