import { readonly, ref, shallowRef, watch } from 'vue'
import { failureOf, type AuthFailure } from '../core/index.ts'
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
  const failure = shallowRef<AuthFailure | null>(null)

  watch(signInNeeded, (needed) => {
    if (needed) failure.value = null
  })

  async function signInAgain(): Promise<void> {
    failure.value = null
    working.value = true
    try {
      const signedIn = await session.signInInPlace()
      if (!signedIn) failure.value = { code: 'window-closed' }
    } catch (error) {
      failure.value = failureOf(error)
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
