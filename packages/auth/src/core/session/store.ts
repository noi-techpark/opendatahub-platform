import {
  createState,
  derived,
  type Readable,
  type State,
} from '../state/index.ts'
import { decodeClaims, randomToken, type TokenSet } from '../pkce/index.ts'

/** What the person should know about a sign-in they did not ask for. */
export interface SessionNotice {
  code: 'unreachable'
}

/**
 * `checking`: a hint says a session is probably alive and Keycloak has not confirmed it yet.
 * Without a hint a page is `signed-out` from the start, and becomes `signed-in` if the check finds
 * a session after all.
 */
export type SessionStatus = 'checking' | 'signed-in' | 'signed-out'

/**
 * The "probably signed in" cookie. Its value is a random nonce made at each sign-in: it names
 * nobody, and what an app remembers about the person (a name, a language) is kept with it and
 * believed only while it is the cookie's.
 */
export interface SessionHint {
  get(): string | null
  set(value: string): void
  clear(): void
}

export interface Held {
  tokens: TokenSet
  user: string
  subject: string
  /** The nonce of the sign-in at the time it was adopted; the cookie may have changed since. */
  nonce: string | null
}

/**
 * The state every part of the session works on. `epoch` counts the endings of a session: work
 * that started in an older epoch (a renewal, a code exchange) must not adopt what it fetched.
 */
export function createSessionStore(hint: SessionHint) {
  const held: State<Held | null> = createState<Held | null>(null)
  const status = createState<SessionStatus>(
    hint.get() === null ? 'signed-out' : 'checking',
  )
  // The refresh token was refused: the page keeps what it shows and asks for a sign-in in place.
  const signInNeeded = createState(false)
  // Counts renewals that followed a 401 and sign-ins made in place, for what must load again.
  const recovered = createState(0)
  const notice = createState<SessionNotice | null>(null)
  const endListeners = new Set<() => void>()
  const adoptedHooks = new Set<(tokens: TokenSet) => void>()
  const clearedHooks = new Set<() => void>()
  const lapseListeners = new Set<() => void>()
  let epoch = 0

  function end(): void {
    endListeners.forEach((listener) => listener())
  }

  /**
   * False, and nothing adopted, when the session ended after `startedIn` was read. `new` is a
   * sign-in the person has just made, which gets a nonce of its own; `keep` continues one (a
   * renewal, a session found by the check), whose nonce other apps of the domain already know.
   */
  function adopt(
    tokens: TokenSet,
    startedIn: number,
    nonce: 'new' | 'keep' = 'keep',
  ): boolean {
    if (startedIn !== epoch) return false
    const claims = decodeClaims(tokens.accessToken)
    const previous = held.get()
    const subject = String(claims.sub ?? '')
    const another = previous !== null && previous.subject !== subject
    // A renewal continues the sign-in that is held, whatever the cookie says now. Anything else
    // takes the cookie's nonce, a session another app's check found, unless it is a sign-in the
    // person has just made, or another person's over this one, or there is no nonce: that makes one.
    const continued = nonce === 'keep' && previous !== null && !another
    if (!continued && (nonce === 'new' || another || hint.get() === null)) {
      hint.set(randomToken(16))
    }
    const next: Held = {
      tokens,
      user: String(claims.preferred_username ?? ''),
      subject,
      nonce: continued ? previous.nonce : hint.get(),
    }
    if (another) {
      epoch++
      end()
    }
    held.set(next)
    status.set('signed-in')
    signInNeeded.set(false)
    notice.set(null)
    adoptedHooks.forEach((hook) => hook(tokens))
    return true
  }

  function clear(): void {
    epoch++
    clearedHooks.forEach((hook) => hook())
    notice.set(null)
    signInNeeded.set(false)
    held.set(null)
    status.set('signed-out')
    hint.clear()
    end()
  }

  /** The check has its answer: no session is held, whatever the hint said. */
  function settle(): void {
    if (status.get() === 'checking') status.set('signed-out')
  }

  /**
   * Keycloak answered that it holds no session this page may use: what was remembered for the
   * person goes, and the next page does not expect one. A Keycloak that cannot be asked is not
   * an answer and calls nothing of this.
   */
  function lapse(): void {
    hint.clear()
    notice.set(null)
    settle()
    lapseListeners.forEach((listener) => listener())
  }

  /** Resolves once a hinted session is confirmed or refuted; at once when nothing is being checked. */
  function settled(): Promise<void> {
    if (status.get() !== 'checking') return Promise.resolve()
    return new Promise((resolve) => {
      const stop = status.subscribe(() => {
        stop()
        resolve()
      })
    })
  }

  return {
    held,
    status: status as Readable<SessionStatus>,
    settle,
    lapse,
    hint: () => hint.get(),
    heldHint: () => held.get()?.nonce ?? null,
    /** A new nonce for the sign-in that is held: what was remembered under the old one is not believed any more. */
    rotateHint: () => {
      if (held.get() === null) return
      const nonce = randomToken(16)
      hint.set(nonce)
      held.set({ ...held.get()!, nonce })
    },
    settled,
    signInNeeded,
    recovered,
    notice,
    signedIn: derived(held, (current) => current !== null),
    user: derived(held, (current) => current?.user ?? ''),
    subject: derived(held, (current) => current?.subject ?? ''),
    accessToken: derived(held, (current) => current?.tokens.accessToken ?? ''),
    epoch: () => epoch,
    adopt,
    clear,
    onAdopted(hook: (tokens: TokenSet) => void): void {
      adoptedHooks.add(hook)
    },
    onCleared(hook: () => void): void {
      clearedHooks.add(hook)
    },
    onLapse(listener: () => void): () => void {
      lapseListeners.add(listener)
      return () => lapseListeners.delete(listener)
    },
    onEnd(listener: () => void): () => void {
      endListeners.add(listener)
      return () => endListeners.delete(listener)
    },
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>
