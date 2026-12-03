import { createAuthFetch, scopeOf } from '../fetch/index.ts'
import type { SessionContext } from './context.ts'
import { createCallback } from './callback.ts'
import { defaultSilentPath } from './constants.ts'
import { normaliseOrigins, type SessionOptions } from './options.ts'
import { createPopup } from './popup.ts'
import { createRenewal } from './renewal.ts'
import { createSignIn } from './signin.ts'
import { createSilentCheck } from './silent.ts'
import { createSessionStore, type SessionHint } from './store.ts'

// A session without hint cookies: pages start signed out and learn of a session from the check.
const noHint: SessionHint = { get: () => null, set: () => {}, clear: () => {} }

export function createSession(options: SessionOptions) {
  const callbackPath = options.callbackPath ?? '/auth/callback'
  const context: SessionContext = {
    oidc: {
      issuer: options.issuer.replace(/\/+$/, ''),
      clientId: options.clientId,
    },
    store: createSessionStore(options.hint ?? noHint),
    send: options.fetch ?? ((input, init) => fetch(input, init)),
    navigate:
      options.navigate ?? ((url: string) => window.location.assign(url)),
    callbackPath,
    silentPath: options.silentPath ?? defaultSilentPath,
    signedOutPath: options.signedOutPath ?? '/',
    redirectUri: () => `${window.location.origin}${callbackPath}`,
    authorizeParams: options.authorizeParams ?? (() => ({})),
  }
  const { store } = context
  const renewal = createRenewal(context)
  const signing = createSignIn(context)
  const callback = createCallback(
    context,
    options.ssoTimeout,
    renewal.forgetRecoveries,
  )
  const silent = createSilentCheck(context, options.ssoTimeout, {
    signInPending: callback.pending,
    forgetRecoveries: renewal.forgetRecoveries,
    endKeycloakSession: signing.endKeycloakSession,
  })
  const popup = createPopup(context, renewal.forgetRecoveries)
  const origins = normaliseOrigins(options.apiOrigins ?? [])
  const authFetch = createAuthFetch({
    fetch: context.send,
    accessToken: store.accessToken.get,
    epoch: store.epoch,
    unauthorized: renewal.unauthorized,
    settled: store.settled,
    scopes: origins.map((origin) => ({ origin, path: '/' })),
  })

  /**
   * `fetch` that adds the bearer to requests under `apiUrl` only (its origin, one of the session's
   * API origins, and its path), for code the app hands its person's access to. The token is read at
   * each request, so it is the renewed one; a 401 is sent once more after a renewal and never asks
   * the person to sign in; a redirect of a request that carries the bearer is an error.
   */
  function fetchFor(apiUrl: string): typeof fetch {
    const scope = scopeOf(apiUrl)
    if (!origins.includes(scope.origin)) {
      throw new Error(
        `${apiUrl} is not an API of this session; its origins are ${origins.join(', ')}.`,
      )
    }
    return createAuthFetch({
      fetch: context.send,
      accessToken: store.accessToken.get,
      epoch: store.epoch,
      unauthorized: renewal.retryOnce,
      settled: store.settled,
      scopes: [scope],
      redirect: 'error',
    })
  }

  return {
    signedIn: store.signedIn,
    /**
     * `checking` while a hint says a session is probably alive and Keycloak has not answered; a page
     * shows what it remembers then. `signed-out` is final until a sign-in.
     */
    status: store.status,
    /** The nonce of the sign-in the hint cookie names, null without one; what an app remembers is kept with it. */
    hint: store.hint,
    user: store.user,
    /** The Keycloak subject of the signed-in user; empty when signed out. */
    subject: store.subject,
    accessToken: store.accessToken,
    signInNeeded: store.signInNeeded,
    recovered: store.recovered,
    notice: store.notice,
    /** `fetch` that adds the bearer for the API origins and retries once after a 401. */
    fetch: authFetch,
    fetchFor,
    signIn: signing.signIn,
    register: signing.register,
    signOut: signing.signOut,
    signInPending: callback.pending,
    /**
     * Signs in with the session Keycloak holds, asked in a hidden iframe so the page is never
     * left. Resolves when Keycloak has answered or the timeout passed; call it once the app is mounted.
     */
    checkSso: silent.check,
    completeLogin: callback.completeLogin,
    answerOpener: callback.answerOpener,
    signInInPlace: popup.signInInPlace,
    unauthorized: renewal.unauthorized,
    /**
     * Runs when the session ends: sign-out, failure, or another user signing in over it. The app
     * drops what it loaded for the user that left.
     */
    onEnd: store.onEnd,
    /** Keycloak answered that it holds no session: what was remembered for the person goes. */
    onLapse: store.onLapse,
    /** A new nonce for the held sign-in, when what is remembered under the old one is another person's. */
    rotateHint: store.rotateHint,
    /** The nonce of the sign-in that is held, null when none is. */
    heldHint: store.heldHint,
  }
}

export type Session = ReturnType<typeof createSession>
