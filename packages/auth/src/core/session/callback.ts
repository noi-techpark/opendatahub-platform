import type { SessionContext } from './context.ts'
import { exchangeCode } from '../pkce/index.ts'
import { AuthError } from '../errors.ts'
import { signInMessage, signInWindow } from './constants.ts'
import { safePath } from './safe-path.ts'
import {
  answerFor,
  decline,
  dropFlow,
  peekFlow,
  remember,
  remembered,
  rememberAnswer,
} from './storage.ts'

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

/**
 * The callback page was reached with nothing to complete: its answer was already used, as when
 * the Back button leaves Keycloak's login, or it carries no answer at all. Nothing went wrong.
 */
export class NothingToComplete extends Error {
  readonly next: string

  constructor(next: string) {
    super('There is no sign-in to complete.')
    this.name = 'NothingToComplete'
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
      throw refused(flow, query)
    }
    dropFlow()
    rememberAnswer(flow.state, flow.next, 'used')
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

  // A tab whose session Keycloak may still hold keeps restoring it; only a tab without one is
  // left declined, so its next page does not go back to the login it just left.
  function leave(): void {
    if (!remembered()) decline()
  }

  // An answer this tab used or abandoned, or an empty visit with no flow to answer, is no failure;
  // anything else that does not belong to the stored flow may come from another tab and is refused.
  function refused(
    flow: ReturnType<typeof peekFlow>,
    query: URLSearchParams,
  ): Error {
    const known = answerFor(query.get('state'))
    if (known !== null) {
      const next = safePath(known.next)
      // The person signed in on the login they came back to, after leaving it: no verifier is left
      // for the code, and Keycloak now has a session, so a new sign-in completes at once.
      if (known.kind === 'abandoned' && query.has('code')) {
        return new SignInRequired(next)
      }
      leave()
      return new NothingToComplete(next)
    }
    const empty = !query.has('code') && !query.has('error')
    if (!flow && empty) {
      leave()
      return new NothingToComplete('/')
    }
    return new AuthError('answer-mismatch')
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
      {
        code,
        verifier: flow.verifier,
        redirectUri: flow.redirectUri ?? redirectUri(),
      },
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
