import type { AccountCapabilities } from '@opendatahub/api'
import { ref } from 'vue'
import { useAppContext } from '../context.ts'

/** What the account allows the person to change, read once the page opens. */
export function useAccountCapabilities() {
  const { iam } = useAppContext()
  const capabilities = ref<AccountCapabilities | null>(null)
  const status = ref<'loading' | 'ready' | 'error'>('loading')

  async function load(): Promise<void> {
    status.value = 'loading'
    try {
      capabilities.value = await iam.accountCapabilities()
      status.value = 'ready'
    } catch (error) {
      console.error('The account capabilities could not be loaded.', error)
      status.value = 'error'
    }
  }

  void load()
  return { capabilities, status, load }
}
