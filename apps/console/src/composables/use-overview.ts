import { useSessionState } from '@opendatahub/auth/vue'
import { useAccess } from '@opendatahub/identity/vue'
import { useDisplayName } from '@opendatahub/ui-shell'
import { computed } from 'vue'

/** What the overview shows: who the person is and their roles. */
export function useOverview() {
  const { signedIn, status } = useSessionState()
  const displayName = useDisplayName()
  const access = useAccess()
  return {
    /** A session is held: what needs the token may be read. */
    signedIn,
    /** A session is held or a hint says one is alive and Keycloak has not answered: draw the signed-in page. */
    present: computed(() => status.value !== 'signed-out'),
    /** The first name, empty until there is one: the greeting waits for it. */
    firstName: computed(() => displayName.value.trim().split(/\s+/)[0] ?? ''),
    accessReady: access.ready,
    failed: computed(() => access.status.value === 'error'),
    /** No role anywhere, whatever open tools there are: the person who just arrived. */
    isNewcomer: computed(
      () => access.ready.value && (access.data.value ?? []).length === 0,
    ),
  }
}
