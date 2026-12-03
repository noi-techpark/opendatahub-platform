import { readableRef, useSessionState } from '@opendatahub/auth/vue'
import { useIdentity, useMe } from '@opendatahub/identity/vue'
import {
  computed,
  inject,
  onScopeDispose,
  ref,
  watch,
  type ComputedRef,
} from 'vue'
import { iamWaitKey } from './iam-wait.ts'

/**
 * The name the account corner and the greeting show. Signed in: the name IAM gives. While a hint
 * says a session is alive and Keycloak has not answered, and until IAM has answered after a
 * sign-in: the name this origin remembers for this sign-in, else nothing, so a username never
 * stands in for the name and then changes. If IAM fails or is later than `wait`, the username.
 * Without a provider, as in a bare test, the wait is none.
 */
export function useDisplayName(
  wait: number = inject(iamWaitKey, 0),
): ComputedRef<string> {
  const { status, user } = useSessionState()
  const me = useMe()
  const remembered = readableRef(useIdentity().cachedName)
  const late = ref(wait <= 0)
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    status,
    (current) => {
      clearTimeout(timer)
      late.value = wait <= 0
      if (current === 'signed-in' && wait > 0) {
        timer = setTimeout(() => (late.value = true), wait)
      }
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(timer))
  return computed(() => {
    if (status.value === 'checking') return remembered.value
    const answered = me.data.value?.name || me.data.value?.username
    if (answered) return answered
    if (remembered.value) return remembered.value
    return me.status.value === 'error' || late.value ? user.value : ''
  })
}
