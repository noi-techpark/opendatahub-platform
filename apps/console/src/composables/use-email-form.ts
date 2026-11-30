import type { MessageKey } from '@opendatahub/i18n'
import { useMe } from '@opendatahub/identity/vue'
import { computed, ref } from 'vue'
import { useAppContext } from '../context.ts'
import { accountErrorKey } from './account-error.ts'

/**
 * The email change: IAM writes the address as unverified and mails a link to it, so what the
 * person sees afterwards is the pending verification, not a finished change.
 */
export function useEmailForm() {
  const { iam, config } = useAppContext()
  const me = useMe()
  const email = ref('')
  const password = ref('')
  const submitting = ref(false)
  const resending = ref(false)
  const sentTo = ref<string | null>(null)
  const resentTo = ref<string | null>(null)
  const emailError = ref<MessageKey | null>(null)
  const passwordError = ref<MessageKey | null>(null)
  const formError = ref<MessageKey | null>(null)

  const redirectUri = computed(
    () => new URL('/profile', config.appUrls.console).href,
  )
  const unverified = computed(
    () => me.data.value !== null && !me.data.value.emailVerified,
  )

  function validate(): boolean {
    emailError.value =
      email.value.trim() === '' ? 'console.profile.errors.required' : null
    passwordError.value =
      password.value === '' ? 'console.profile.errors.required' : null
    return emailError.value === null && passwordError.value === null
  }

  function fail(key: MessageKey): void {
    if (key === 'console.profile.errors.wrongPassword') {
      passwordError.value = key
    } else if (key === 'console.profile.errors.invalidEmail') {
      emailError.value = key
    } else {
      formError.value = key
    }
  }

  async function submit(): Promise<void> {
    sentTo.value = resentTo.value = null
    formError.value = null
    if (!validate()) return
    submitting.value = true
    const address = email.value.trim()
    try {
      await iam.changeEmail({
        email: address,
        currentPassword: password.value,
        redirectUri: redirectUri.value,
      })
      sentTo.value = address
      email.value = password.value = ''
      await me.load()
    } catch (failure) {
      fail(accountErrorKey(failure))
    } finally {
      submitting.value = false
    }
  }

  async function resend(): Promise<void> {
    sentTo.value = resentTo.value = null
    formError.value = null
    resending.value = true
    try {
      await iam.resendEmailVerification(redirectUri.value)
      resentTo.value = me.data.value?.email ?? ''
    } catch (failure) {
      fail(accountErrorKey(failure))
    } finally {
      resending.value = false
    }
  }

  return {
    email,
    password,
    submitting,
    resending,
    sentTo,
    resentTo,
    unverified,
    emailError,
    passwordError,
    formError,
    submit,
    resend,
  }
}
