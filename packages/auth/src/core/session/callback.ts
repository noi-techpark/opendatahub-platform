import type { SessionContext } from './context.ts'
import { exchangeCode } from '../pkce/index.ts'
import { AuthError } from '../errors.ts'
import { signInMessage, signInWindow } from './constants.ts'
import { safePath } from './safe-path.ts'
import { dropFlow, peekFlow, remember } from './storage.ts'

const loginRequired = ['login_required', 'interaction_required']

/** Keycloak had no session to answer a silent sign-in; the person must sign in. */
export class SignInRequired extends Error {
  readonly next: string

  constructor(next: string) {
    super('Your sign-in ended. Sign in again to continue.')
    this.name = 'SignInRequired'
    this.next = next
  }
}

/** What Keycloak's answer on the callback page leads to. */
export function createCallback(
  { oidc, store, send, redirectUri }: SessionContext,
  forgetRecoveries: () => void,
) {
  /** In the sign-in window: hands the answer to the page that opened it and closes. */
  function answerOpener(search: string): boolean {
    if (window.name !== signInWindow || !window.opener) return false
    window.opener.postMessage(
      { type: signInMessage, query: search },
      window.location.origin,
    )
    window.close()
    return true
  }

  /**
   * On the callback page: turns Keycloak's answer into a session and returns where to go next.
   * Only an answer whose `state` belongs to a request of this tab is believed, including the
   * text of an error it carries; any other answer is refused alike and leaves the tab as it was.
   */
  async function completeLogin(query: URLSearchParams): Promise<string> {
    const flow = peekFlow()
    if (!flow || query.get('state') !== flow.state) {
      throw new AuthError('answer-mismatch')
    }
    dropFlow()
    const next = safePath(flow.next)
    try {
      return await answer(flow, query, next)
    } catch (error) {
      // A retry returns to where the person was going, so the failure carries it.
      if (error instanceof SignInRequired) throw error
      throw error instanceof AuthError
        ? new AuthError(error.code, error.detail, next)
        : new AuthError('unexpected', String(error), next)
    }
  }

  async function answer(
    flow: NonNullable<ReturnType<typeof peekFlow>>,
    query: URLSearchParams,
    next: string,
  ): Promise<string> {
    const error = query.get('error')
    if (flow.silent && error && loginRequired.includes(error)) {
      store.clear()
      throw new SignInRequired(next)
    }
    const failure = query.get('error_description') || error
    if (failure) {
      remember(false)
      throw new AuthError('refused', failure)
    }
    const code = query.get('code')
    if (!code) throw new AuthError('answer-mismatch')
    const startedIn = store.epoch()
    const tokens = await exchangeCode(
      oidc,
      { code, verifier: flow.verifier, redirectUri: redirectUri() },
      send,
    )
    if (!store.adopt(tokens, startedIn)) {
      throw new AuthError('ended')
    }
    forgetRecoveries()
    return next
  }

  return { answerOpener, completeLogin }
}
