import { readonly, ref, watch } from 'vue'
import { useSession } from './plugin.ts'
import { useSessionState } from './session-state.ts'

/**
 * The logic of the "your sign-in ended" prompt: `open` while the refresh token was refused and
 * the person must sign in again, in a window of their own so the page and its forms stay.
 */
export function useSessionExpired() {
  const session = useSession()
  const { signInNeeded } = useSessionState()
  const working = ref(false)
  const failure = ref('')

  watch(signInNeeded, (needed) => {
    if (needed) failure.value = ''
  })

  async function signInAgain(): Promise<void> {
    failure.value = ''
    working.value = true
    try {
      const signedIn = await session.signInInPlace()
      if (!signedIn) failure.value = 'The sign-in window was closed.'
    } catch (error) {
      failure.value = (error as Error).message
    } finally {
      working.value = false
    }
  }

  return {
    open: signInNeeded,
    working: readonly(working),
    failure: readonly(failure),
    signInAgain,
    signOut: () => session.signOut(),
  }
}
