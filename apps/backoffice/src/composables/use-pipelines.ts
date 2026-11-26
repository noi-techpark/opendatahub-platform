import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { result, retryRead } from '../api/result.ts'
import { engine } from './use-engine.ts'

const refreshInterval = 15_000

// The newest run of a flow, for the flow list. Test runs are not listed by the engine unless asked.
export function useLastRun(flow: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(
      () => ['engine', 'runs', 'last', toValue(flow)] as const,
    ),
    queryFn: async ({ signal }) => {
      const page = result(
        await engine.GET('/orchestrator/flow-runs', {
          params: { query: { flow: toValue(flow), pagesize: 1 } },
          signal,
        }),
      )
      return page.items[0] ?? null
    },
    retry: retryRead,
    refetchInterval: refreshInterval,
  })
}

export interface FlowRunTargetInput {
  flow: string
  distributionId?: string
  datasetId?: string
  force: boolean
}

// A manual run of a flow for any target kind; `force` overrides a pause that holds it.
export function useStartFlowRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: FlowRunTargetInput) =>
      result(
        await engine.POST('/orchestrator/flow-runs', {
          body: {
            flow: input.flow,
            ...(input.distributionId
              ? { distributionId: input.distributionId }
              : {}),
            ...(input.datasetId ? { datasetId: input.datasetId } : {}),
            force: input.force,
          },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['engine', 'runs'] }),
        client.invalidateQueries({
          queryKey: ['engine', 'distribution-flows'],
        }),
      ]),
  })
}
