import { useSessionState } from '@opendatahub/auth/vue'
import { useAccess, useApps, useMe } from '@opendatahub/identity/vue'
import { computed } from 'vue'

/** What the overview shows: who the person is, the tools IAM says they may open and their roles. */
export function useOverview() {
  const { signedIn, user } = useSessionState()
  const me = useMe()
  const apps = useApps()
  const access = useAccess()
  const failed = computed(
    () => apps.status.value === 'error' || access.status.value === 'error',
  )
  return {
    signedIn,
    firstName: computed(() => {
      const name = me.data.value?.name || me.data.value?.username || user.value
      return name.trim().split(/\s+/)[0] ?? ''
    }),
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
