import { onMounted, readonly, shallowRef } from 'vue'
import { SignInRequired } from '../core/index.ts'
import { useSession } from './plugin.ts'

export type CallbackOutcome =
  | { status: 'working' }
  /** This is the sign-in window: the answer went to the page that opened it. */
  | { status: 'handed-over' }
  /** The session is open; navigate to `next` inside the app, not by reloading the page. */
  | { status: 'signed-in'; next: string }
  /** A silent sign-in found no Keycloak session; show the page signed out or start a sign-in. */
  | { status: 'sign-in-required'; next: string }
  | { status: 'failed'; message: string }

/**
 * The logic of the callback route, without its markup: completes the sign-in when the component
 * mounts and reports what happened, for the app's page to show or act on.
 */
export function useAuthCallback(
  search: () => string = () => window.location.search,
) {
  const session = useSession()
  const outcome = shallowRef<CallbackOutcome>({ status: 'working' })

  async function complete(): Promise<void> {
    if (session.answerOpener(search())) {
      outcome.value = { status: 'handed-over' }
      return
    }
    try {
      const next = await session.completeLogin(new URLSearchParams(search()))
      outcome.value = { status: 'signed-in', next }
    } catch (error) {
      outcome.value =
        error instanceof SignInRequired
          ? { status: 'sign-in-required', next: error.next }
          : { status: 'failed', message: (error as Error).message }
    }
  }

  onMounted(complete)

  return {
    outcome: readonly(outcome),
    /** Starts a new sign-in after a failed one. */
    retry: (next = '/') => session.signIn(next),
  }
}
