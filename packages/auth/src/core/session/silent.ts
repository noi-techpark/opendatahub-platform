import { authorizeUrl, challengeFor, randomToken } from '../pkce/index.ts'
import type { SessionContext } from './context.ts'
import { silentPath } from './constants.ts'
import { onCallbackPath } from './safe-path.ts'
import { declined, dropFlow, peekFlow, storeFlow } from './storage.ts'

const answerWindow = 4_000

/**
 * The single sign-on check of an app that renders signed out: a hidden iframe asks Keycloak for a
 * code with `prompt=none`, and the page it ends on (`silentPath`) posts its address to this
 * window, where the callback completes the sign-in as for any other. Without a session, in time or
 * at all, the page stays as it is.
 */
export function createSilentCheck(
  {
    oidc,
    store,
    callbackPath,
    authorizeParams,
  }: Pick<
    SessionContext,
    'oidc' | 'store' | 'callbackPath' | 'authorizeParams'
  >,
  completeLogin: (query: URLSearchParams) => Promise<string>,
) {
  // A sign-in left unanswered in this tab is one the person turned down; a check of its own cut
  // short by a reload is not, or single sign-on would stay off in this tab.
  function unwanted(): boolean {
    const left = peekFlow()
    return (
      store.held.get() !== null ||
      onCallbackPath(callbackPath) ||
      declined() ||
      (left !== null && !(left.silent && left.redirectUri)) ||
      window.self !== window.top
    )
  }

  function awaitAnswer(state: string): Promise<URLSearchParams | null> {
    return new Promise((resolve) => {
      const finish = (query: URLSearchParams | null) => {
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        resolve(query)
      }
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return
        if (typeof event.data !== 'string') return
        const query = new URLSearchParams(event.data.split('?')[1] ?? '')
        if (query.get('state') === state) finish(query)
      }
      const timer = setTimeout(() => finish(null), answerWindow)
      window.addEventListener('message', onMessage)
    })
  }

  async function check(): Promise<void> {
    if (unwanted()) return
    const state = randomToken(16)
    const verifier = randomToken(48)
    const redirectUri = `${window.location.origin}${silentPath}`
    const frame = document.createElement('iframe')
    frame.hidden = true
    try {
      storeFlow({ state, verifier, next: '/', silent: true, redirectUri })
      const answer = awaitAnswer(state)
      frame.src = authorizeUrl(oidc, {
        redirectUri,
        state,
        challenge: await challengeFor(verifier),
        silent: true,
        extra: authorizeParams(),
      })
      document.body.append(frame)
      const query = await answer
      if (query) await completeLogin(query)
    } catch {
      // No session, no answer or no sign-in: the page stays signed out.
    } finally {
      frame.remove()
      if (peekFlow()?.state === state) dropFlow()
    }
  }

  return { check }
}
