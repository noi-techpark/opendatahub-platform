import { useSessionState } from '@opendatahub/auth/vue'
import { computed } from 'vue'
import { initialsOf } from './initials.ts'
import { useDisplayName } from './use-display-name.ts'

/**
 * The person the header shows: nobody when signed out or without a hint, so it offers to log in;
 * otherwise the name of `useDisplayName`, or an empty badge of the same size until there is one.
 */
export function useHeaderUser(wait: number) {
  const { status } = useSessionState()
  const name = useDisplayName(wait)
  const present = computed(() => status.value !== 'signed-out')
  // An empty badge is not as tall as one with letters.
  const initials = computed(() => initialsOf(name.value) || ' ')
  return {
    signedIn: present,
    name,
    initials,
    user: computed(() =>
      present.value
        ? { name: name.value, initials: initials.value }
        : undefined,
    ),
  }
}
