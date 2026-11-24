import type { ApiClient, ApiToken } from '@opendatahub/api'
import { ref } from 'vue'
import { useAppContext } from '../context.ts'

export type LoadStatus = 'loading' | 'ready' | 'error'

/** The person's active tokens and the APIs they can be scoped to, with revoking. */
export function useTokens() {
  const { iam } = useAppContext()
  const tokens = ref<ApiToken[]>([])
  const apis = ref<ApiClient[]>([])
  const status = ref<LoadStatus>('loading')

  async function load(): Promise<void> {
    status.value = 'loading'
    try {
      const [listed, scopes] = await Promise.all([iam.listTokens(), iam.apis()])
      tokens.value = listed
      apis.value = scopes
      status.value = 'ready'
    } catch {
      status.value = 'error'
    }
  }

  /** Revokes one token and reads the list again, so another tab's changes show too. */
  async function revoke(id: string): Promise<void> {
    await iam.revokeToken(id)
    tokens.value = await iam.listTokens()
  }

  void load()
  return { tokens, apis, status, load, revoke }
}
