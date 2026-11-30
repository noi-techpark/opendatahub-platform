import type { Me } from '@opendatahub/api'
import type { MessageKey } from '@opendatahub/i18n'
import { useMe } from '@opendatahub/identity/vue'
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppContext } from '../context.ts'
import { accountErrorKey } from './account-error.ts'

/**
 * Follows the link of the mail IAM sent to a new address: posts its token once for the person who is
 * signed in, and takes the token out of the address bar, where it would stay in history.
 */
export function useEmailConfirmation() {
  const { iam } = useAppContext()
  const route = useRoute()
  const router = useRouter()
  const me = useMe()
  const status = ref<'confirming' | 'done' | 'failed'>('confirming')
  const person = ref<Me | null>(null)
  const error = ref<MessageKey | null>(null)

  async function confirm(): Promise<void> {
    const token = route.query.token
    if (typeof token !== 'string' || token === '') {
      error.value = 'console.profile.errors.invalidLink'
      status.value = 'failed'
      return
    }
    void router.replace({ path: route.path })
    try {
      person.value = await iam.confirmEmail(token)
      status.value = 'done'
      await me.load()
    } catch (failure) {
      error.value = accountErrorKey(failure)
      status.value = 'failed'
    }
  }

  onMounted(() => void confirm())
  return { status, person, error }
}
