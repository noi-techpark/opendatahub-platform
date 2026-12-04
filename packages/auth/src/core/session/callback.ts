import type { SessionContext } from './context.ts'
import { exchangeCode } from '../pkce/index.ts'
import { AuthError } from '../errors.ts'
import { codeOf } from './code.ts'
import { withDeadline } from './deadline.ts'
import { signInMessage, signInWindow } from './constants.ts'
import { onCallbackPath, safePath } from './safe-path.ts'
import {
  answeredNext,
  dropFlow,
  peekFlow,
  rememberAnswer,
  type Flow,
} from './storage.ts'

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
  { oidc, store, send, redirectUri, callbackPath }: SessionContext,
  ssoTimeout: number,
  forgetRecoveries: () => void,
) {
  // The answer is being completed: its flow is gone from the tab's storage, but nothing else may
  // ask Keycloak or touch the session until the exchange has ended.
  let completing = false

  function inSignInWindow(): boolean {
    return window.name === signInWindow && Boolean(window.opener)
  }

  /**
   * True while the page is about to complete a sign-in: the sign-in window, or the callback page
   * whose address carries the answer (a code or an error) to the request stored in this tab. The
   * person who comes back may be the one the page knew, and nothing else may ask Keycloak or
   * touch the session meanwhile.
   */
  function pending(): boolean {
    if (completing) return true
    if (!onCallbackPath(callbackPath)) return false
    if (inSignInWindow()) return true
    const flow = peekFlow()
    if (flow === null) return false
    const query = new URLSearchParams(window.location.search)
    return (
      query.get('state') === flow.state &&
      (query.has('code') || query.has('error'))
    )
  }

  /** In the sign-in window: hands the answer to the page that opened it and closes. */
  function answerOpener(search: string): boolean {
    if (!inSignInWindow()) return false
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
    rememberAnswer(flow.state, flow.next)
    const next = safePath(flow.next)
    completing = true
    try {
      await answer(flow, query)
      return next
    } catch (error) {
      // Keycloak refusing is an answer that nobody is signed in; anything else is no answer.
      if (error instanceof AuthError && error.code === 'refused') store.lapse()
      else store.settle()
      // A retry returns to where the person was going, so the failure carries it.
      throw error instanceof AuthError
        ? new AuthError(error.code, error.detail, next)
        : new AuthError('unexpected', String(error), next)
    } finally {
      completing = false
    }
  }

  // An answer this tab already used, or a visit while this tab started no sign-in, is no failure:
  // the e-mail verification link of a registration opens Keycloak's answer in a new tab, whose code
  // is never exchanged here; Keycloak's session it left is found by the page's SSO check instead.
  // An answer to another request while this tab waits for its own is refused.
  function refused(flow: Flow | null, query: URLSearchParams): Error {
    const used = answeredNext(query.get('state'))
    if (used !== null) {
      // A request of this tab that this visit is not the answer to will not be answered from here.
      dropFlow()
      return new NothingToComplete(safePath(used))
    }
    if (!flow) return new NothingToComplete('/')
    return new AuthError('answer-mismatch')
  }

  async function answer(flow: Flow, query: URLSearchParams): Promise<void> {
    const code = codeOf(query)
    const startedIn = store.epoch()
    const tokens = await withDeadline(send, ssoTimeout, (timed) =>
      exchangeCode(
        oidc,
        { code, verifier: flow.verifier, redirectUri: redirectUri() },
        timed,
      ),
    )
    if (!store.adopt(tokens, startedIn, 'new')) {
      throw new AuthError('ended')
    }
    forgetRecoveries()
  }

  return { answerOpener, completeLogin, pending }
}
