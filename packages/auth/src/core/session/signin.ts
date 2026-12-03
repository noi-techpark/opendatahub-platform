import {
  authorizeUrl,
  challengeFor,
  logoutUrl,
  randomToken,
} from '../pkce/index.ts'
import type { SessionContext } from './context.ts'
import { currentPath, safePath } from './safe-path.ts'
import { clearSigningOut, markSigningOut, storeFlow } from './storage.ts'

/** Sending the browser to Keycloak to sign in, and to end the session there. */
export function createSignIn({
  oidc,
  store,
  navigate,
  redirectUri,
  signedOutPath,
  authorizeParams,
}: SessionContext) {
  async function beginLogin(next: string, register = false): Promise<void> {
    const state = randomToken(16)
    const verifier = randomToken(48)
    storeFlow({ state, verifier, next })
    clearSigningOut()
    navigate(
      authorizeUrl(oidc, {
        redirectUri: redirectUri(),
        state,
        challenge: await challengeFor(verifier),
        register,
        extra: authorizeParams(),
      }),
    )
  }

  /** Leaves the page for Keycloak's login; `next` is where the person returns to. */
  function signIn(next: string = currentPath()): Promise<void> {
    return beginLogin(safePath(next))
  }

  /** Leaves the page for Keycloak's registration; the person returns to `next` signed in. */
  function register(next: string = currentPath()): Promise<void> {
    return beginLogin(safePath(next), true)
  }

  /** Leaves the page for Keycloak to end its session, which then returns to `signedOutPath`. */
  function endKeycloakSession(idToken: string): void {
    navigate(
      logoutUrl(oidc, idToken, `${window.location.origin}${signedOutPath}`),
    )
  }

  // A person who signs out while a hint is still being checked is signed out too: the marker makes
  // the check that is under way, or the next load, end Keycloak's session instead of adopting it.
  function signOut(): void {
    const idToken = store.held.get()?.tokens.idToken ?? ''
    const wasSignedIn = store.held.get() !== null
    const wasChecking = store.status.get() === 'checking'
    if (wasSignedIn || wasChecking) markSigningOut(store.hint())
    store.clear()
    if (wasSignedIn) endKeycloakSession(idToken)
  }

  return { signIn, register, signOut, endKeycloakSession }
}
