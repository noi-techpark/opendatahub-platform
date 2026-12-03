import { useSessionState } from '@opendatahub/auth/vue'
import { useAccess, useApps } from '@opendatahub/identity/vue'
import { useDisplayName } from '@opendatahub/ui-shell'
import { computed } from 'vue'

/** What the overview shows: who the person is, the tools IAM says they may open and their roles. */
export function useOverview() {
  const { signedIn, status } = useSessionState()
  const displayName = useDisplayName()
  const apps = useApps()
  const access = useAccess()
  const failed = computed(
    () => apps.status.value === 'error' || access.status.value === 'error',
  )
  return {
    /** A session is held: what needs the token may be read. */
    signedIn,
    /** A session is held or a hint says one is alive and Keycloak has not answered: draw the signed-in page. */
    present: computed(() => status.value !== 'signed-out'),
    /** The first name, empty until there is one: the greeting waits for it. */
    firstName: computed(() => displayName.value.trim().split(/\s+/)[0] ?? ''),
    tools: computed(() => apps.data.value ?? []),
    toolsReady: apps.ready,
    access: computed(() => access.data.value ?? []),
    accessReady: access.ready,
    failed,
    /** No role anywhere, whatever open tools there are: the person who just arrived. */
    isNewcomer: computed(
      () => access.ready.value && (access.data.value ?? []).length === 0,
    ),
    reload: () => Promise.all([apps.load(), access.load()]),
  }
}
