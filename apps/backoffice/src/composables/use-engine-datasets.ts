import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { catalog } from '../api/client.ts'
import { readAllPages } from '../api/paging.ts'
import { result, retryRead } from '../api/result.ts'
import type { Nature, StandardName } from '../api/types.ts'
import type { DatasetFlows } from './engine-types.ts'
import { engine, engineKeys } from './use-engine.ts'

const pageSize = 200
const refreshInterval = 20_000

export interface DatasetListFilter {
  standard: string
  nature: Nature | ''
}

// Every dataset of the catalog, page after page, narrowed by standard and nature on the
// server. Text search is applied by the page, since the list endpoint has no text query.
export function useAllDatasets(filter: MaybeRefOrGetter<DatasetListFilter>) {
  return useQuery({
    queryKey: computed(
      () => ['engine', 'dataset-list', toValue(filter)] as const,
    ),
    queryFn: async ({ signal }) => {
      const current = toValue(filter)
      return readAllPages(async (pagenumber) =>
        result(
          await catalog.GET('/v1/datasets', {
            params: {
              query: {
                ...(current.standard
                  ? { standard: [current.standard as StandardName] }
                  : {}),
                ...(current.nature ? { nature: [current.nature] } : {}),
                pagenumber,
                pagesize: pageSize,
              },
            },
            signal,
          }),
        ),
      )
    },
    retry: retryRead,
    staleTime: 60_000,
  })
}

export type Resolution =
  { ok: true; value: DatasetFlows } | { ok: false; message: string }

export interface ResolvedFilter {
  standard: string
  nature: Nature | ''
  // Only the datasets this flow applies to, each with only that flow.
  flow?: string
}

// What the engine resolves for every dataset that matches the filter, page after page of
// `GET /orchestrator/dataset-flows`, so a tab of hundreds of rows asks the engine a handful of times.
// A pause, an override or a binding change invalidates it with the other engine queries, and it
// is asked again every few seconds.
export function useResolvedDatasets(filter: MaybeRefOrGetter<ResolvedFilter>) {
  const query = useQuery({
    queryKey: computed(() => engineKeys.allDatasetFlows(toValue(filter))),
    queryFn: async ({ signal }) => {
      const current = toValue(filter)
      let requests = 0
      const items = await readAllPages(async (pagenumber) => {
        requests++
        return result(
          await engine.GET('/orchestrator/dataset-flows', {
            params: {
              query: {
                ...(current.flow ? { flow: current.flow } : {}),
                ...(current.standard
                  ? { standard: current.standard as StandardName }
                  : {}),
                ...(current.nature ? { nature: current.nature } : {}),
                pagenumber,
                pagesize: pageSize,
              },
            },
            signal,
          }),
        )
      })
      return {
        byId: new Map(items.map((item) => [item.datasetId, item])),
        requests,
      }
    },
    retry: retryRead,
    refetchInterval: refreshInterval,
  })

  return {
    query,
    // The resolution of one dataset; undefined until the engine has answered.
    resolutionOf(id: string): Resolution | undefined {
      if (query.error.value)
        return { ok: false, message: query.error.value.message }
      const found = query.data.value?.byId.get(id)
      return found ? { ok: true, value: found } : undefined
    },
    // The engine lists every dataset of the catalog; one it does not list yet was registered
    // after its answer was read.
    settled: computed(() => query.isSuccess.value || query.isError.value),
    requests: computed(() => query.data.value?.requests ?? 0),
  }
}
