import type { MessageKey } from '@opendatahub/i18n'
import { ref } from 'vue'
import { useAppContext } from '../context.ts'
import { accountErrorKey, backendExplanation } from './account-error.ts'

/**
 * The password change: current, new and the new one again, with the backend's policy shown as it
 * words it. A change also ends the person's other sign-ins, which the page says.
 */
export function usePasswordForm() {
  const { iam } = useAppContext()
  const current = ref('')
  const next = ref('')
  const confirm = ref('')
  const submitting = ref(false)
  const saved = ref(false)
  const otherSessionsEnded = ref(false)
  const currentError = ref<MessageKey | null>(null)
  const nextError = ref<MessageKey | null>(null)
  const confirmError = ref<MessageKey | null>(null)
  const policyDetail = ref<string | null>(null)
  const formError = ref<MessageKey | null>(null)

  function clearErrors(): void {
    currentError.value = nextError.value = confirmError.value = null
    formError.value = null
    policyDetail.value = null
  }

  function validate(): boolean {
    currentError.value =
      current.value === '' ? 'console.profile.errors.required' : null
    nextError.value =
      next.value === ''
        ? 'console.profile.errors.required'
        : next.value === current.value
          ? 'console.profile.errors.samePassword'
          : null
    confirmError.value =
      confirm.value !== next.value ? 'console.profile.errors.mismatch' : null
    return (
      currentError.value === null &&
      nextError.value === null &&
      confirmError.value === null
    )
  }

  async function submit(): Promise<void> {
    saved.value = false
    clearErrors()
    if (!validate()) return
    submitting.value = true
    try {
      const result = await iam.changePassword({
        currentPassword: current.value,
        newPassword: next.value,
      })
      otherSessionsEnded.value = result.otherSessionsEnded
      current.value = next.value = confirm.value = ''
      saved.value = true
    } catch (failure) {
      const key = accountErrorKey(failure)
      if (key === 'console.profile.errors.wrongPassword') {
        currentError.value = key
      } else if (
        key === 'console.profile.errors.policy' ||
        key === 'console.profile.errors.samePassword'
      ) {
        nextError.value = key
        policyDetail.value = backendExplanation(failure) ?? null
      } else {
        formError.value = key
      }
    } finally {
      submitting.value = false
    }
  }

  return {
    current,
    next,
    confirm,
    submitting,
    saved,
    otherSessionsEnded,
    currentError,
    nextError,
    confirmError,
    policyDetail,
    formError,
    submit,
  }
}
