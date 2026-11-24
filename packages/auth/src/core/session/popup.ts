import {
  authorizeUrl,
  challengeFor,
  exchangeCode,
  randomToken,
} from '../pkce/index.ts'
import type { SessionContext } from './context.ts'
import { answerMismatch, signInMessage, signInWindow } from './constants.ts'

const pollInterval = 500

/** Signing in again in a window of its own, so the page that asked is never left. */
export function createPopup(
  { oidc, store, send, redirectUri }: SessionContext,
  forgetRecoveries: () => void,
) {
  async function exchangeAnswer(
    query: URLSearchParams,
    request: { state: string; verifier: string; startedIn: number },
  ): Promise<boolean> {
    if (query.get('state') !== request.state) throw new Error(answerMismatch)
    const failure = query.get('error_description') || query.get('error')
    if (failure) throw new Error(failure)
    const code = query.get('code')
    if (!code) throw new Error(answerMismatch)
    const tokens = await exchangeCode(
      oidc,
      { code, verifier: request.verifier, redirectUri: redirectUri() },
      send,
    )
    return store.adopt(tokens, request.startedIn)
  }

  /**
   * Resolves false when the window is closed unanswered, or when the session ended while the
   * person signed in, so the page that asked, and the forms on it, are never left.
   */
  async function signInInPlace(): Promise<boolean> {
    const popup = window.open('', signInWindow, 'popup,width=520,height=720')
    if (!popup) {
      throw new Error(
        'The browser blocked the sign-in window. Allow pop-ups for this page and try again.',
      )
    }
    const startedIn = store.epoch()
    const state = randomToken(16)
    const verifier = randomToken(48)
    popup.location.href = authorizeUrl(oidc, {
      redirectUri: redirectUri(),
      state,
      challenge: await challengeFor(verifier),
    })
    return new Promise<boolean>((resolve, reject) => {
      let closedSeen = false
      const stop = () => {
        window.removeEventListener('message', onAnswer)
        clearInterval(poll)
      }
      const onAnswer = (event: MessageEvent) => {
        const data = event.data as { type?: string; query?: string } | null
        if (event.origin !== window.location.origin) return
        if (data?.type !== signInMessage) return
        stop()
        exchangeAnswer(new URLSearchParams(data.query ?? ''), {
          state,
          verifier,
          startedIn,
        })
          .then((adopted) => {
            if (adopted) {
              forgetRecoveries()
              store.recovered.set(store.recovered.get() + 1)
            }
            resolve(adopted)
          })
          .catch(reject)
      }
      // The answer is posted just before the window closes, so it may still be queued when the
      // close is first seen; the next tick settles it.
      const poll = setInterval(() => {
        if (!popup.closed) return
        if (!closedSeen) {
          closedSeen = true
          return
        }
        stop()
        resolve(false)
      }, pollInterval)
      window.addEventListener('message', onAnswer)
    })
  }

  return { signInInPlace }
}
