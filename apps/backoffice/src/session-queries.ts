import type { Session } from '@opendatahub/auth'
import type { QueryClient } from '@tanstack/vue-query'

/**
 * Keeps what the app loaded in step with the session: it is dropped when the session ends, so one
 * person's data is never shown to the next, and loaded again once a lapsed session was recovered,
 * so pages that failed while it was down fill in without a reload.
 */
export function followSession(
  session: Pick<Session, 'onEnd' | 'recovered'>,
  client: QueryClient,
): () => void {
  const stopEnd = session.onEnd(() => client.clear())
  const stopRecovered = session.recovered.subscribe(() => {
    void client.invalidateQueries()
  })
  return () => {
    stopEnd()
    stopRecovered()
  }
}
