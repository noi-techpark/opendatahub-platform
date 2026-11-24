import { useSession, useSessionState } from '@opendatahub/auth/vue'
import type { AppConfig } from '@opendatahub/config'
import { useApps, useMe } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import { initialsOf } from './initials.ts'

export interface UserMenuOptions {
  config: Pick<AppConfig, 'iamUrl'>
  navigate: (url: string) => void
}

/** What the header shows about the person: name from IAM, their tools, and sign-in and sign-out. */
export function useUserMenu({ config, navigate }: UserMenuOptions) {
  const session = useSession()
  const { signedIn, user } = useSessionState()
  const me = useMe()
  const apps = useApps()
  const name = computed(
    () => me.data.value?.name || me.data.value?.username || user.value,
  )
  return {
    signedIn,
    name,
    initials: computed(() => initialsOf(name.value)),
    tools: computed(() => apps.data.value ?? []),
    signIn: () => session.signIn(),
    signOut: () => session.signOut(),
    openAccount: () => navigate(config.iamUrl),
    open: navigate,
  }
}
