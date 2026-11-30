import type { ApiClient, ApiToken } from '@opendatahub/api'
import { useAccessToken } from '@opendatahub/auth/vue'
import { ref, watch } from 'vue'
import { useAppContext } from '../context.ts'
import {
  isSessionFailure,
  loadFailureOf,
  type LoadFailure,
} from './load-failure.ts'

export type LoadStatus = 'loading' | 'ready' | 'error'

/**
 * The person's active tokens, with revoking, and, unless `withApis` is false, the APIs they can be
 * scoped to (the credentials page names a token's APIs by them; the overview does not).
 *
 * A read refused with 401 means the session could not renew when it was made; the list is read
 * again as soon as the session holds another access token, by renewal or by signing in again.
 */
export function useTokens({ withApis = true }: { withApis?: boolean } = {}) {
  const { iam } = useAppContext()
  const accessToken = useAccessToken()
  const tokens = ref<ApiToken[]>([])
  const apis = ref<ApiClient[]>([])
  const status = ref<LoadStatus>('loading')
  const failure = ref<LoadFailure | null>(null)
  let attempt = 0

  async function load(): Promise<void> {
    const mine = ++attempt
    status.value = 'loading'
    failure.value = null
    try {
      const [listed, scopes] = await Promise.all([
        iam.listTokens(),
        withApis ? iam.apis() : Promise.resolve([]),
      ])
      if (mine !== attempt) return
      tokens.value = listed
      apis.value = scopes
      status.value = 'ready'
    } catch (error) {
      if (mine !== attempt) return
      failure.value = loadFailureOf(error)
      status.value = 'error'
      console.error('The tokens could not be loaded.', failure.value, error)
    }
  }

  watch(accessToken, () => {
    if (status.value === 'error' && isSessionFailure(failure.value)) void load()
  })

  /** Revokes one token, drops it from the list at once, then refreshes the list as a courtesy. */
  async function revoke(id: string): Promise<void> {
    await iam.revokeToken(id)
    tokens.value = tokens.value.filter((token) => token.id !== id)
    try {
      tokens.value = await iam.listTokens()
    } catch {
      // The token is gone; a failed refresh only leaves the list as it is.
    }
  }

  void load()
  return { tokens, apis, status, failure, load, revoke }
}
