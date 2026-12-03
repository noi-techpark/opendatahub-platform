import { AuthError } from '../errors.ts'

export interface Flow {
  state: string
  verifier: string
  next: string
}

const flowKey = 'opendatahub-oidc-flow'

export function storeFlow(flow: Flow): void {
  try {
    sessionStorage.setItem(flowKey, JSON.stringify(flow))
  } catch {
    throw new AuthError('storage-blocked')
  }
}

export function peekFlow(): Flow | null {
  try {
    const raw = sessionStorage.getItem(flowKey)
    if (!raw) return null
    const flow = JSON.parse(raw) as Partial<Flow>
    const valid =
      typeof flow.state === 'string' &&
      typeof flow.verifier === 'string' &&
      typeof flow.next === 'string'
    return valid ? (flow as Flow) : null
  } catch {
    return null
  }
}

export function dropFlow(): void {
  try {
    sessionStorage.removeItem(flowKey)
  } catch {
    // Nothing stored, nothing to drop.
  }
}

const answeredKey = 'opendatahub-oidc-answered'
const answeredKept = 5

interface Answer {
  state: string
  next: string
}

function isAnswer(value: unknown): value is Answer {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<Answer>
  return typeof entry.state === 'string' && typeof entry.next === 'string'
}

function readAnswers(): Answer[] {
  try {
    const parsed: unknown = JSON.parse(
      sessionStorage.getItem(answeredKey) ?? '[]',
    )
    return Array.isArray(parsed) ? parsed.filter(isAnswer) : []
  } catch {
    return []
  }
}

/** Remembers the request whose answer was completed, so a later visit to that answer is recognised. */
export function rememberAnswer(state: string, next: string): void {
  try {
    const kept = readAnswers()
      .filter((entry) => entry.state !== state)
      .slice(-(answeredKept - 1))
    sessionStorage.setItem(
      answeredKey,
      JSON.stringify([...kept, { state, next }]),
    )
  } catch {
    // Without storage the Back button shows the failure page, which offers a retry.
  }
}

/** Where the request whose answer carried `state` was going, when this tab completed it. */
export function answeredNext(state: string | null): string | null {
  if (!state) return null
  return readAnswers().find((entry) => entry.state === state)?.next ?? null
}

const signingOutKey = 'opendatahub-oidc-signing-out'
// A sign-out of a session whose hint could not be read still counts, as a marker of its own.
const noNonce = '-'

/**
 * Sign-out is under way in this tab: the page was sent to Keycloak to end its session, which was
 * the sign-in `nonce` names. If that never arrives (Stop, Back, Keycloak down), the next load must
 * not sign the person in again with the session Keycloak still holds.
 */
export function markSigningOut(nonce: string | null): void {
  try {
    sessionStorage.setItem(signingOutKey, nonce ?? noNonce)
  } catch {
    // Without storage a sign-out that does not arrive is undone by the next load.
  }
}

/** The nonce of the sign-in being signed out (`''` if it had none), or null when no sign-out is under way. */
export function signingOutOf(): string | null {
  try {
    const marked = sessionStorage.getItem(signingOutKey)
    return marked === null ? null : marked === noNonce ? '' : marked
  } catch {
    return null
  }
}

export function clearSigningOut(): void {
  try {
    sessionStorage.removeItem(signingOutKey)
  } catch {
    // Nothing stored, nothing to clear.
  }
}
