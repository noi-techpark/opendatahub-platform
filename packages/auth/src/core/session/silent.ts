import {
  authorizeUrl,
  challengeFor,
  exchangeCode,
  randomToken,
} from '../pkce/index.ts'
import { AuthError } from '../errors.ts'
import type { SessionContext } from './context.ts'
import { codeOf } from './code.ts'
import { withDeadline } from './deadline.ts'
import { clearSigningOut, signingOutOf } from './storage.ts'

// Keycloak's answers that mean it holds no session it may use without showing a page.
const noSession = [
  'login_required',
  'interaction_required',
  'consent_required',
  'account_selection_required',
]

// Its answers that say Keycloak, or what it depends on, is not able to answer now.
const unavailable = ['server_error', 'temporarily_unavailable']

/**
 * `signed-in`: Keycloak held a session and the tokens are adopted. `signed-out`: it held none.
 * `unreachable`: no answer in time, or its code could not be exchanged; with `announce` the
 * session's notice says so. `refused`: it answered with an error that is not "no session".
 * `leaving`: a sign-out of this tab had not reached Keycloak, so the window is being sent there
 * again and nothing was adopted. `skipped`: nothing was adopted, because a session is held, the
 * page is about to complete a sign-in or is a frame itself, or the session ended meanwhile.
 */
export type SsoOutcome =
  'signed-in' | 'signed-out' | 'unreachable' | 'refused' | 'leaving' | 'skipped'

export interface SsoCheckOptions {
  /** Whether an `unreachable` outcome sets the session's notice, for an app that shows it. */
  announce: boolean
}

/**
 * Keycloak's single sign-on check: a hidden iframe asks for a code with `prompt=none`, and the
 * page it ends on (`silentPath`) posts its address to this window, whose code is exchanged here.
 * The request lives in memory, so a sign-in the person has under way in this tab is left alone.
 * Keycloak's cookies reach the frame because it is on a site of the same domain as the app.
 */
export function createSilentCheck(
  {
    oidc,
    store,
    send,
    silentPath,
    authorizeParams,
  }: Pick<
    SessionContext,
    'oidc' | 'store' | 'send' | 'silentPath' | 'authorizeParams'
  >,
  ssoTimeout: number,
  dependencies: {
    signInPending: () => boolean
    forgetRecoveries: () => void
    endKeycloakSession: (idToken: string) => void
  },
) {
  // A page that is about to complete a sign-in stays `checking` until the callback settles it.
  function unwanted(): boolean {
    if (store.held.get() !== null || dependencies.signInPending()) return true
    if (window.self === window.top) return false
    store.settle()
    return true
  }

  function awaitAnswer(
    state: string,
    frame: HTMLIFrameElement,
  ): Promise<URLSearchParams | null> {
    return new Promise((resolve) => {
      const finish = (query: URLSearchParams | null) => {
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        resolve(query)
      }
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return
        if (event.source === null || event.source !== frame.contentWindow)
          return
        if (typeof event.data !== 'string') return
        const query = new URLSearchParams(event.data.split('?')[1] ?? '')
        if (query.get('state') === state) finish(query)
      }
      const timer = setTimeout(() => finish(null), ssoTimeout)
      window.addEventListener('message', onMessage)
    })
  }

  // A sign-out of this tab that did not arrive is finished instead of undone, unless another
  // sign-in has been made since: its nonce is then the hint's, and the marker is stale.
  function signOutUnderWay(): boolean {
    const marked = signingOutOf()
    if (marked === null) return false
    const current = store.hint()
    if (current !== null && current !== marked) {
      clearSigningOut()
      return false
    }
    return true
  }

  async function exchange(
    query: URLSearchParams,
    request: { verifier: string; redirectUri: string; startedIn: number },
  ): Promise<SsoOutcome> {
    const tokens = await withDeadline(send, ssoTimeout, (timed) =>
      exchangeCode(
        oidc,
        {
          code: codeOf(query),
          verifier: request.verifier,
          redirectUri: request.redirectUri,
        },
        timed,
      ),
    )
    if (signOutUnderWay()) {
      dependencies.endKeycloakSession(tokens.idToken)
      return 'leaving'
    }
    if (!store.adopt(tokens, request.startedIn)) return 'skipped'
    dependencies.forgetRecoveries()
    return 'signed-in'
  }

  async function ask(): Promise<SsoOutcome> {
    const startedIn = store.epoch()
    const state = randomToken(16)
    const verifier = randomToken(48)
    const redirectUri = `${window.location.origin}${silentPath}`
    const frame = document.createElement('iframe')
    frame.hidden = true
    try {
      const answer = awaitAnswer(state, frame)
      frame.src = authorizeUrl(oidc, {
        redirectUri,
        state,
        challenge: await challengeFor(verifier),
        silent: true,
        extra: authorizeParams(),
      })
      document.body.append(frame)
      const query = await answer
      if (!query) return 'unreachable'
      const error = query.get('error')
      if (error && noSession.includes(error)) return 'signed-out'
      if (error && unavailable.includes(error)) return 'unreachable'
      return await exchange(query, { verifier, redirectUri, startedIn })
    } catch (error) {
      const refused =
        error instanceof AuthError &&
        (error.code === 'refused' || error.code === 'answer-mismatch')
      return refused ? 'refused' : 'unreachable'
    } finally {
      frame.remove()
    }
  }

  // One check at a time: a second call, a retry while one runs, is the same check.
  let running: Promise<SsoOutcome> | undefined

  function check(options: SsoCheckOptions): Promise<SsoOutcome> {
    running ??= run(options).finally(() => (running = undefined))
    return running
  }

  async function run({ announce }: SsoCheckOptions): Promise<SsoOutcome> {
    if (unwanted()) return 'skipped'
    const outcome = await ask()
    if (outcome === 'signed-out' || outcome === 'refused') {
      clearSigningOut()
      store.lapse()
    }
    if (outcome === 'unreachable' && announce) {
      store.notice.set({ code: 'unreachable' })
    }
    store.settle()
    return outcome
  }

  return { check }
}
