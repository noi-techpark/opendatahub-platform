import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { catalog } from '../api/client.ts'
import { result, retryRead } from '../api/result.ts'
import type { DistributionSummary, Nature, StandardName } from '../api/types.ts'
import type { DistributionFlows } from './engine-types.ts'
import { engine, engineKeys } from './use-engine.ts'

const pageSize = 200
const refreshInterval = 20_000

export interface DistributionListFilter {
  standard: string
  nature: Nature | ''
}

// Every distribution of the catalog, page after page, narrowed by standard and nature on the
// server. Text search is applied by the page, since the list endpoint has no text query.
export function useAllDistributions(
  filter: MaybeRefOrGetter<DistributionListFilter>,
) {
  return useQuery({
    queryKey: computed(
      () => ['engine', 'distribution-list', toValue(filter)] as const,
    ),
    queryFn: async ({ signal }) => {
      const current = toValue(filter)
      const items: DistributionSummary[] = []
      let cursor: string | undefined
      do {
        const page = result(
          await catalog.GET('/v1/distributions', {
            params: {
              query: {
                ...(current.standard
                  ? { standard: [current.standard as StandardName] }
                  : {}),
                ...(current.nature ? { nature: [current.nature] } : {}),
                limit: pageSize,
                ...(cursor ? { cursor } : {}),
              },
            },
            signal,
          }),
        )
        items.push(...page.items)
        cursor = page.nextCursor ?? undefined
      } while (cursor)
      return items
    },
    retry: retryRead,
    staleTime: 60_000,
  })
}

export type Resolution =
  { ok: true; value: DistributionFlows } | { ok: false; message: string }

export interface ResolvedFilter {
  standard: string
  nature: Nature | ''
  // Only the distributions this flow applies to, each with only that flow.
  flow?: string
}

// What the engine resolves for every distribution that matches the filter, page after page of
// `GET /orchestrator/distribution-flows`, so a tab of hundreds of rows asks the engine a handful of times.
// A pause, an override or a binding change invalidates it with the other engine queries, and it
// is asked again every few seconds.
export function useResolvedDistributions(
  filter: MaybeRefOrGetter<ResolvedFilter>,
) {
  const query = useQuery({
    queryKey: computed(() => engineKeys.allDistributionFlows(toValue(filter))),
    queryFn: async ({ signal }) => {
      const current = toValue(filter)
      const items: DistributionFlows[] = []
      let requests = 0
      let cursor: string | undefined
      do {
        const page = result(
          await engine.GET('/orchestrator/distribution-flows', {
            params: {
              query: {
                ...(current.flow ? { flow: current.flow } : {}),
                ...(current.standard
                  ? { standard: current.standard as StandardName }
                  : {}),
                ...(current.nature ? { nature: current.nature } : {}),
                limit: pageSize,
                ...(cursor ? { cursor } : {}),
              },
            },
            signal,
          }),
        )
        requests++
        items.push(...page.items)
        cursor = page.nextCursor ?? undefined
      } while (cursor)
      return {
        byId: new Map(items.map((item) => [item.distributionId, item])),
        requests,
      }
    },
    retry: retryRead,
    refetchInterval: refreshInterval,
  })

  return {
    query,
    // The resolution of one distribution; undefined until the engine has answered.
    resolutionOf(id: string): Resolution | undefined {
      if (query.error.value)
        return { ok: false, message: query.error.value.message }
      const found = query.data.value?.byId.get(id)
      return found ? { ok: true, value: found } : undefined
    },
    // The engine lists every distribution of the catalog; one it does not list yet was registered
    // after its answer was read.
    settled: computed(() => query.isSuccess.value || query.isError.value),
    requests: computed(() => query.data.value?.requests ?? 0),
  }
}
