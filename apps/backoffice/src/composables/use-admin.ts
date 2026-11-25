import { computed, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/vue-query'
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
  DatasetInput,
  DistributionInput,
  DistributionPage,
  ToolInput,
} from '../api/types.ts'
import { runActive } from '../components/pipelines/engine.ts'
import type { FlowRun } from './engine-types.ts'
import { keys } from './use-catalog.ts'
import { useFlowRuns, useRunFlow } from './use-engine.ts'

export const adminKeys = {
  datasets: (q: string) => ['admin', 'datasets', q] as const,
  distributions: (datasetId: string) =>
    ['admin', 'distributions', datasetId] as const,
  enhancements: (id: string) => ['admin', 'enhancements', id] as const,
  probes: (id: string) => ['admin', 'probes', id] as const,
  projection: (id: string) => ['admin', 'projection', id] as const,
  timeseriesIndex: ['admin', 'timeseries-index'] as const,
  timeseriesCount: ['admin', 'timeseries-index', 'count'] as const,
}

export function useAdminDatasets(q: Ref<string>) {
  return useInfiniteQuery({
    queryKey: computed(() => adminKeys.datasets(q.value)),
    queryFn: async ({ pageParam, signal }) =>
      result(
        await catalog.GET('/v1/datasets', {
          params: {
            query: {
              ...(q.value ? { q: q.value } : {}),
              limit: 50,
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
          signal,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    retry: retryRead,
  })
}

export function useAdminDistributions(datasetId: Ref<string>) {
  return useInfiniteQuery({
    queryKey: computed(() => adminKeys.distributions(datasetId.value)),
    queryFn: async ({ pageParam, signal }) =>
      result(
        await catalog.GET('/v1/distributions', {
          params: {
            query: {
              ...(datasetId.value ? { datasetId: datasetId.value } : {}),
              limit: 50,
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
          signal,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: DistributionPage) => page.nextCursor,
    retry: retryRead,
  })
}

export function useEnhancements(id: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => adminKeys.enhancements(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/admin/distributions/{id}/enhancements', {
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
        await catalog.GET('/v1/admin/distributions/{id}/probes', {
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
          await catalog.GET('/v1/admin/datasets/{id}/projection', {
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
    onSuccess: (dataset) => {
      client.setQueryData(keys.dataset(dataset.id), dataset)
      return client.invalidateQueries({ queryKey: ['admin', 'datasets'] })
    },
  })
}

export function useSaveDistribution() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: DistributionInput }) =>
      result(
        await catalog.PUT('/v1/distributions/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: async (distribution) => {
      client.setQueryData(keys.distribution(distribution.id), distribution)
      await client.invalidateQueries({
        queryKey: keys.dataset(distribution.datasetId),
      })
      return client.invalidateQueries({ queryKey: ['admin', 'distributions'] })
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

// The index list carries no total, so its pages are walked at the largest page size.
export function useTimeseriesCount() {
  return useQuery({
    queryKey: adminKeys.timeseriesCount,
    queryFn: async ({ signal }) => {
      let count = 0
      let cursor: string | undefined
      do {
        const page = result(
          await catalog.GET('/v1/timeseries', {
            params: { query: { limit: 200, ...(cursor ? { cursor } : {}) } },
            signal,
          }),
        )
        count += page.items.length
        cursor = page.nextCursor
      } while (cursor)
      return count
    },
    retry: retryRead,
  })
}

export type RebuildOutcome =
  | { state: 'queued'; run: FlowRun }
  | { state: 'already-running'; detail: string }

const timeseriesIndexRuns = {
  flow: 'timeseries-index',
  distributionId: '',
  datasetId: '',
  trigger: '' as const,
  status: [],
  hideDismissed: false,
  since: 'any' as const,
}

export function useTimeseriesIndexRuns(
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const client = useQueryClient()
  const runs = useFlowRuns(timeseriesIndexRuns, enabled)
  const newest = computed(() => runs.data.value?.pages[0]?.items[0])
  watch(
    () => newest.value?.status,
    (status, previous) => {
      if (previous && status !== previous && !runActive(newest.value))
        void client.invalidateQueries({ queryKey: adminKeys.timeseriesIndex })
    },
  )
  return runs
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
