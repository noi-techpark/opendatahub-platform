import { useSessionState } from '@opendatahub/auth/vue'
import { useApps, useMe } from '@opendatahub/identity/vue'
import { computed } from 'vue'

/** What the overview shows: who the person is and the tools IAM says they may open. */
export function useOverview() {
  const { signedIn, user } = useSessionState()
  const me = useMe()
  const apps = useApps()
  return {
    signedIn,
    name: computed(
      () => me.data.value?.name || me.data.value?.username || user.value,
    ),
    tools: computed(() => apps.data.value ?? []),
    toolsReady: apps.ready,
  }
}
