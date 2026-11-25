import type { ApiClient, ApiToken } from '@opendatahub/api'
import { ref } from 'vue'
import { useAppContext } from '../context.ts'

export type LoadStatus = 'loading' | 'ready' | 'error'

/**
 * The person's active tokens, with revoking, and, unless `withApis` is false, the APIs they can be
 * scoped to (the credentials page names a token's APIs by them; the overview does not).
 */
export function useTokens({ withApis = true }: { withApis?: boolean } = {}) {
  const { iam } = useAppContext()
  const tokens = ref<ApiToken[]>([])
  const apis = ref<ApiClient[]>([])
  const status = ref<LoadStatus>('loading')

  async function load(): Promise<void> {
    status.value = 'loading'
    try {
      const [listed, scopes] = await Promise.all([
        iam.listTokens(),
        withApis ? iam.apis() : Promise.resolve([]),
      ])
      tokens.value = listed
      apis.value = scopes
      status.value = 'ready'
    } catch {
      status.value = 'error'
    }
  }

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
  return { tokens, apis, status, load, revoke }
}
