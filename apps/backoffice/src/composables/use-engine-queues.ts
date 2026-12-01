import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { result, retryRead } from '../api/result.ts'
import { engine, engineKeys } from './use-engine.ts'

/** How often the queues are read again while the view refreshes on its own. */
export const queuesInterval = 10_000

/**
 * The engine's queues, read again every `queuesInterval` while `live` holds. A failed read keeps
 * the last answer in `data` and sets `error`, so the view shows what it had and calls it stale.
 */
export function useEngineQueues(live: MaybeRefOrGetter<boolean>) {
  return useQuery({
    queryKey: engineKeys.queues,
    queryFn: async ({ signal }) =>
      result(await engine.GET('/orchestrator/queues', { signal })),
    retry: retryRead,
    refetchInterval: computed(() => (toValue(live) ? queuesInterval : false)),
  })
}
