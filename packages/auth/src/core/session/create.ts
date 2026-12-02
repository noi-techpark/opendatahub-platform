import { createAuthFetch } from '../fetch/index.ts'
import type { SessionContext } from './context.ts'
import { createCallback } from './callback.ts'
import { normaliseOrigins, type SessionOptions } from './options.ts'
import { createPopup } from './popup.ts'
import { createRenewal } from './renewal.ts'
import { createRestore } from './restore.ts'
import { createSignIn } from './signin.ts'
import { createSilentCheck } from './silent.ts'
import { peekFlow } from './storage.ts'
import { createSessionStore } from './store.ts'

export function createSession(options: SessionOptions) {
  const callbackPath = options.callbackPath ?? '/auth/callback'
  const context: SessionContext = {
    oidc: {
      issuer: options.issuer.replace(/\/+$/, ''),
      clientId: options.clientId,
    },
    store: createSessionStore(),
    send: options.fetch ?? ((input, init) => fetch(input, init)),
    navigate:
      options.navigate ?? ((url: string) => window.location.assign(url)),
    callbackPath,
    signedOutPath: options.signedOutPath ?? '/',
    redirectUri: () => `${window.location.origin}${callbackPath}`,
    authorizeParams: options.authorizeParams ?? (() => ({})),
  }
  const { store } = context
  const renewal = createRenewal(context)
  const signing = createSignIn(context)
  const restoring = createRestore(context, signing.beginLogin)
  const callback = createCallback(context, renewal.forgetRecoveries)
  const silent = createSilentCheck(context, callback.completeLogin)
  const popup = createPopup(context, renewal.forgetRecoveries)
  const origins = normaliseOrigins(options.apiOrigins ?? [])
  const fetchWithBearerFor = (bearerOrigins: readonly string[]) =>
    createAuthFetch({
      fetch: context.send,
      accessToken: store.accessToken.get,
      epoch: store.epoch,
      unauthorized: renewal.unauthorized,
      origins: bearerOrigins,
    })
  const authFetch = fetchWithBearerFor(origins)

  /**
   * `fetch` that adds the bearer for the origin of `apiUrl` only, one of the session's API
   * origins: code the app hands its person's access to cannot send the token anywhere else. The
   * token is read at each request, so it is the renewed one, and a 401 is retried after a renewal.
   */
  function fetchFor(apiUrl: string): typeof fetch {
    const [origin] = normaliseOrigins([apiUrl])
    if (!origin || !origins.includes(origin)) {
      throw new Error(
        `${apiUrl} is not an API of this session; its origins are ${origins.join(', ')}.`,
      )
    }
    return fetchWithBearerFor([origin])
  }

  return {
    signedIn: store.signedIn,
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
    canResume: restoring.canResume,
    /**
     * True while a sign-in of this tab has been sent to Keycloak and its answer has not been
     * completed: on the callback page, the person who comes back may be the one the page knew.
     */
    signInPending: () => peekFlow() !== null,
    restore: restoring.restore,
    resume: restoring.resume,
    /**
     * Signs in with the session Keycloak holds for another app of the domain, asked in a hidden
     * iframe. Quiet when there is none; call it after mounting, it does not block.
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
  }
}

export type Session = ReturnType<typeof createSession>
