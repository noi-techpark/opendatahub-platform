import { refreshTokens, TokenError, type TokenSet } from '../pkce/index.ts'
import type { SessionContext } from './context.ts'

// `dropped`: the session ended while the renewal ran, so nothing was adopted.
type Outcome = 'renewed' | 'refused' | 'failed' | 'dropped'

const renewMargin = 30_000
// A 401 right after a renewal is the server's answer, not an expired token; asking again would
// loop. A server that keeps refusing renewed tokens is asked less often each time, then the
// person is.
const renewalGrace = 15_000
const maxRecoveries = 3
const recoveryMemory = 300_000

/** Waits between renewal attempts after a transient failure; the last one repeats. */
export const renewBackoff = [2_000, 5_000, 15_000, 30_000]

/** Keeps the access token fresh and decides what a 401 means. */
export function createRenewal({ oidc, store, send }: SessionContext) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let renewedAt = 0
  let inflight: Promise<Outcome> | undefined
  // Set when a request refused with 401 joined a renewal that was already running, so the queries
  // that failed meanwhile still load again once it succeeds.
  let recoveryWanted = false
  let recoveries = 0
  let recoveredAt = 0

  function cancel(): void {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  function schedule(tokens: TokenSet): void {
    cancel()
    if (!tokens.refreshToken) return
    const delay = Math.max(tokens.expiresAt - Date.now() - renewMargin, 5_000)
    timer = setTimeout(() => void renew(0), delay)
  }

  function retry(failures: number): void {
    cancel()
    const wait = renewBackoff[Math.min(failures, renewBackoff.length - 1)]!
    timer = setTimeout(() => void renew(failures + 1), wait)
  }

  // A refused refresh token ends this session, but the page is not left: a form being edited
  // stays on screen while the person signs in again in a window of its own.
  function expire(): void {
    cancel()
    store.signInNeeded.set(true)
  }

  function refresh(recovering = false): Promise<Outcome> {
    const current = store.held.get()
    if (!current) return Promise.resolve('failed')
    if (!current.tokens.refreshToken) {
      expire()
      return Promise.resolve('refused')
    }
    if (recovering) recoveryWanted = true
    if (inflight) return inflight
    const startedIn = store.epoch()
    const mine: Promise<Outcome> = refreshTokens(
      oidc,
      current.tokens.refreshToken,
      send,
    )
      .then((tokens): Outcome => {
        if (!store.adopt(tokens, startedIn)) return 'dropped'
        if (recoveryWanted) {
          store.recovered.set(store.recovered.get() + 1)
          recoveries++
          recoveredAt = Date.now()
        }
        return 'renewed'
      })
      .catch((error: unknown): Outcome => {
        if (startedIn !== store.epoch()) return 'dropped'
        if (error instanceof TokenError && error.refused) {
          expire()
          return 'refused'
        }
        return 'failed'
      })
      .finally(() => {
        if (inflight !== mine) return
        inflight = undefined
        recoveryWanted = false
      })
    inflight = mine
    return mine
  }

  // A failure that may pass (the network, a restarting Keycloak) is retried with backoff and
  // keeps the session.
  async function renew(failures: number): Promise<void> {
    if ((await refresh()) === 'failed' && store.held.get()) retry(failures)
  }

  /**
   * Whether a request refused with 401 may be sent again: its token was already replaced, or a
   * renewal just succeeded. A refused refresh token opens the sign-in prompt instead. A request
   * sent before the session last ended (`sentEpoch`) belongs to a user who has left: it is never
   * sent again with the bearer of whoever is signed in now.
   */
  async function unauthorized(
    sentToken = '',
    sentEpoch = store.epoch(),
  ): Promise<boolean> {
    const current = store.held.get()
    if (!current || store.signInNeeded.get()) return false
    if (sentEpoch !== store.epoch()) return false
    if (sentToken && sentToken !== current.tokens.accessToken) return true
    // The request left before a running renewal finished: its answer decides, whatever came before.
    if (inflight) return (await refresh(true)) === 'renewed'
    if (Date.now() - recoveredAt > recoveryMemory) recoveries = 0
    if (Date.now() - renewedAt < renewalGrace * 2 ** recoveries) return false
    if (recoveries >= maxRecoveries) {
      expire()
      return false
    }
    return (await refresh(true)) === 'renewed'
  }

  /**
   * Whether a request of code the app handed a `fetchFor` to may be sent once more after a 401.
   * Such code is not the app: its 401s say nothing about the session, so they never count towards
   * asking the person to sign in. Only the session's own renewal, refused, ends it.
   */
  async function retryOnce(
    sentToken = '',
    sentEpoch = store.epoch(),
  ): Promise<boolean> {
    const current = store.held.get()
    if (!current || store.signInNeeded.get()) return false
    if (sentEpoch !== store.epoch()) return false
    if (sentToken && sentToken !== current.tokens.accessToken) return true
    if (!inflight && Date.now() - renewedAt < renewalGrace) return false
    return (await refresh()) === 'renewed'
  }

  store.onAdopted((tokens) => {
    renewedAt = Date.now()
    schedule(tokens)
  })
  store.onCleared(() => {
    cancel()
    recoveries = 0
    inflight = undefined
    recoveryWanted = false
  })

  return {
    unauthorized,
    retryOnce,
    /** A fresh sign-in starts the 401 bookkeeping over. */
    forgetRecoveries(): void {
      recoveries = 0
    },
  }
}
