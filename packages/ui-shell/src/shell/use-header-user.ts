import { useSessionState } from '@opendatahub/auth/vue'
import { useMe } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import { initialsOf } from './initials.ts'

/** The person the header shows: the name IAM gives, or the username until it has answered. */
export function useHeaderUser() {
  const { signedIn, user } = useSessionState()
  const me = useMe()
  const name = computed(
    () => me.data.value?.name || me.data.value?.username || user.value,
  )
  return {
    signedIn,
    name,
    initials: computed(() => initialsOf(name.value)),
    user: computed(() =>
      signedIn.value
        ? { name: name.value, initials: initialsOf(name.value) }
        : undefined,
    ),
  }
}
