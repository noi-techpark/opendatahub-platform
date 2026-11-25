import { createState, derived, type State } from '../state/index.ts'
import { decodeClaims, type TokenSet } from '../pkce/index.ts'
import { clearDeclined, remember } from './storage.ts'

/** What the person should know about a sign-in they did not ask for. */
export interface SessionNotice {
  code: 'unreachable'
}

export interface Held {
  tokens: TokenSet
  user: string
  subject: string
}

/**
 * The state every part of the session works on. `epoch` counts the endings of a session: work
 * that started in an older epoch (a renewal, a code exchange) must not adopt what it fetched.
 */
export function createSessionStore() {
  const held: State<Held | null> = createState<Held | null>(null)
  // The refresh token was refused: the page keeps what it shows and asks for a sign-in in place.
  const signInNeeded = createState(false)
  // Counts renewals that followed a 401 and sign-ins made in place, for what must load again.
  const recovered = createState(0)
  const notice = createState<SessionNotice | null>(null)
  const endListeners = new Set<() => void>()
  const adoptedHooks = new Set<(tokens: TokenSet) => void>()
  const clearedHooks = new Set<() => void>()
  let epoch = 0

  function end(): void {
    endListeners.forEach((listener) => listener())
  }

  /** False, and nothing adopted, when the session ended after `startedIn` was read. */
  function adopt(tokens: TokenSet, startedIn: number): boolean {
    if (startedIn !== epoch) return false
    const claims = decodeClaims(tokens.accessToken)
    const next: Held = {
      tokens,
      user: String(claims.preferred_username ?? ''),
      subject: String(claims.sub ?? ''),
    }
    const previous = held.get()
    if (previous !== null && previous.subject !== next.subject) {
      epoch++
      end()
    }
    held.set(next)
    remember(true)
    clearDeclined()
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
    remember(false)
    end()
  }

  return {
    held,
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
    onEnd(listener: () => void): () => void {
      endListeners.add(listener)
      return () => endListeners.delete(listener)
    },
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>
