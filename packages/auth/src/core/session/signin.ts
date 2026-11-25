import {
  authorizeUrl,
  challengeFor,
  logoutUrl,
  randomToken,
} from '../pkce/index.ts'
import type { SessionContext } from './context.ts'
import { currentPath, safePath } from './safe-path.ts'
import { clearDeclined, decline, storeFlow } from './storage.ts'

/** Sending the browser to Keycloak to sign in, and to end the session there. */
export function createSignIn({
  oidc,
  store,
  navigate,
  redirectUri,
  signedOutPath,
  authorizeParams,
}: SessionContext) {
  async function beginLogin(
    next: string,
    silent = false,
    register = false,
  ): Promise<void> {
    if (!silent) clearDeclined()
    const state = randomToken(16)
    const verifier = randomToken(48)
    storeFlow({ state, verifier, next, ...(silent ? { silent } : {}) })
    navigate(
      authorizeUrl(oidc, {
        redirectUri: redirectUri(),
        state,
        challenge: await challengeFor(verifier),
        silent,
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
    return beginLogin(safePath(next), false, true)
  }

  function signOut(): void {
    const idToken = store.held.get()?.tokens.idToken ?? ''
    const wasSignedIn = store.held.get() !== null
    store.clear()
    if (!wasSignedIn) return
    decline()
    navigate(
      logoutUrl(oidc, idToken, `${window.location.origin}${signedOutPath}`),
    )
  }

  return { beginLogin, signIn, register, signOut }
}
