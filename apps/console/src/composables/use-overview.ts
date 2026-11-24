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
  const ready = computed(() => apps.ready.value && access.ready.value)
  return {
    signedIn,
    name: computed(
      () => me.data.value?.name || me.data.value?.username || user.value,
    ),
    tools: computed(() => apps.data.value ?? []),
    toolsReady: apps.ready,
    access: computed(() => access.data.value ?? []),
    accessReady: access.ready,
    failed,
    /** Nothing to open and no role anywhere: the person who just arrived. */
    isNewcomer: computed(
      () =>
        ready.value &&
        (apps.data.value ?? []).length === 0 &&
        (access.data.value ?? []).length === 0,
    ),
    reload: () => Promise.all([apps.load(), access.load()]),
  }
}
