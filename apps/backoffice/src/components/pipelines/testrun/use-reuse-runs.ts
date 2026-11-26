import { toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { result, retryRead } from '../../../api/result.ts'
import type { FlowRun } from '../../../composables/engine-types.ts'
import { engine } from '../../../composables/use-engine.ts'

const perKind = 10

// The newest runs of a flow whose recorded outputs a test run can still reuse: the scheduled and
// manual runs, and the test runs the editor started, which the list hides unless asked for.
export function useReuseRuns(
  flow: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: ['engine', 'runs', 'reusable', flow] as const,
    queryFn: async ({ signal }): Promise<FlowRun[]> => {
      const name = toValue(flow)
      const [real, test] = await Promise.all(
        [undefined, 'test' as const].map(async (trigger) =>
          result(
            await engine.GET('/orchestrator/flow-runs', {
              params: {
                query: {
                  flow: name,
                  pagesize: perKind,
                  ...(trigger ? { trigger } : {}),
                },
              },
              signal,
            }),
          ),
        ),
      )
      return [...real!.items, ...test!.items]
        .filter((run) => !run.outputsExpired)
        .sort((a, b) => b.queuedAt.localeCompare(a.queuedAt))
    },
    enabled: () => toValue(enabled),
    retry: retryRead,
    refetchInterval: 15_000,
  })
}
