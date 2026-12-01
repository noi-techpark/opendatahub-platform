import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useQuery, useQueryClient, type Query } from '@tanstack/vue-query'
import { result, retryRead } from '../api/result.ts'
import type { EngineQueues } from './engine-types.ts'
import { engine, engineKeys } from './use-engine.ts'

type QueuesQuery = Query<
  EngineQueues,
  Error,
  EngineQueues,
  typeof engineKeys.queues
>

/** How often the queues are read again while the view refreshes on its own. */
export const queuesInterval = 10_000

/**
 * The engine's queues, read again every `queuesInterval` while `live` holds. A failed refresh
 * keeps the last answer in `data` and sets `error`, so the view shows what it had and calls it
 * stale. Paused, the figures stay as they are: no timer, no read on focus or reconnect, and a read
 * in flight is cancelled.
 */
export function useEngineQueues(live: MaybeRefOrGetter<boolean>) {
  const client = useQueryClient()
  const on = computed(() => toValue(live))
  // A first read that failed waits for the retry button: refreshing it would flip the page
  // between loading and the error every interval.
  const interval = computed(() => {
    const running = on.value
    return (query: QueuesQuery) => {
      const failedFirst =
        query.state.status === 'error' && query.state.data === undefined
      return running && !failedFirst ? queuesInterval : false
    }
  })
  watch(on, (running) => {
    if (!running) void client.cancelQueries({ queryKey: engineKeys.queues })
  })
  return useQuery({
    queryKey: engineKeys.queues,
    queryFn: async ({ signal }) =>
      result(await engine.GET('/orchestrator/queues', { signal })),
    retry: retryRead,
    refetchInterval: interval,
    refetchOnWindowFocus: on,
    refetchOnReconnect: on,
  })
}
