import { onBeforeUnmount, onMounted, readonly, shallowRef } from 'vue'
import {
  failureOf,
  NothingToComplete,
  SignInRequired,
  type AuthFailure,
} from '../core/index.ts'
import { useSession } from './plugin.ts'

export type CallbackOutcome =
  | { status: 'working' }
  /** This is the sign-in window: the answer went to the page that opened it. */
  | { status: 'handed-over' }
  /** The session is open; navigate to `next` inside the app, not by reloading the page. */
  | { status: 'signed-in'; next: string }
  /** A silent sign-in found no Keycloak session; show the page signed out or start a sign-in. */
  | { status: 'sign-in-required'; next: string }
  /** Nothing to complete, as when Back left Keycloak's login; replace the page with `next`. */
  | { status: 'left'; next: string }
  /** `failure.code` is stable; the app chooses the text; `failure.next` is where a retry returns to. */
  | { status: 'failed'; failure: AuthFailure }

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
    const query = search()
    if (session.answerOpener(query)) {
      outcome.value = { status: 'handed-over' }
      return
    }
    try {
      const next = await session.completeLogin(new URLSearchParams(query))
      outcome.value = { status: 'signed-in', next }
    } catch (error) {
      if (error instanceof SignInRequired) {
        outcome.value = { status: 'sign-in-required', next: error.next }
      } else if (error instanceof NothingToComplete) {
        outcome.value = { status: 'left', next: error.next }
      } else {
        outcome.value = { status: 'failed', failure: failureOf(error) }
      }
    }
  }

  // A page restored from the back-forward cache keeps its first outcome and never mounts again.
  function restored(event: PageTransitionEvent): void {
    if (!event.persisted) return
    outcome.value = { status: 'working' }
    void complete()
  }

  onMounted(() => {
    window.addEventListener('pageshow', restored)
    void complete()
  })
  onBeforeUnmount(() => window.removeEventListener('pageshow', restored))

  return {
    outcome: readonly(outcome),
    /** Starts a new sign-in after a failed one, back to where the failed one was going. */
    retry: (next?: string) => {
      const current = outcome.value
      const target =
        current.status === 'failed' ? current.failure.next : undefined
      return session.signIn(next ?? target ?? '/')
    },
  }
}
