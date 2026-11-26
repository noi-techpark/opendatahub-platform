import { AuthError } from '../errors.ts'
export interface Flow {
  state: string
  verifier: string
  next: string
  silent?: boolean
  /** The redirect URI the request was sent with, when it is not the callback page. */
  redirectUri?: string
}

const flowKey = 'opendatahub-oidc-flow'
// A marker only: tokens stay in memory, so a reload finds nothing to resume from but the
// knowledge that Keycloak's own session may be alive.
const resumeKey = 'opendatahub-oidc-session'

export function remember(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(resumeKey, '1')
    else sessionStorage.removeItem(resumeKey)
  } catch {
    // Without storage a reload cannot resume; the person signs in again.
  }
}

export function remembered(): boolean {
  try {
    return sessionStorage.getItem(resumeKey) === '1'
  } catch {
    return false
  }
}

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
const declinedKey = 'opendatahub-oidc-declined'

/**
 * `used`: the answer was completed in this tab. `abandoned`: the request was dropped unanswered,
 * as when the person left Keycloak's login for the app; an answer that still arrives for it, from
 * the login page they come back to, has no verifier left and starts a new sign-in instead.
 */
export type AnswerKind = 'used' | 'abandoned'

interface Answer {
  state: string
  next: string
  kind: AnswerKind
}

function isAnswer(value: unknown): value is Answer {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<Answer>
  return (
    typeof entry.state === 'string' &&
    typeof entry.next === 'string' &&
    (entry.kind === 'used' || entry.kind === 'abandoned')
  )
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

/** Remembers what became of a request, so a later visit to its answer is recognised. */
export function rememberAnswer(
  state: string,
  next: string,
  kind: AnswerKind,
): void {
  try {
    const kept = readAnswers()
      .filter((entry) => entry.state !== state)
      .slice(-(answeredKept - 1))
    sessionStorage.setItem(
      answeredKey,
      JSON.stringify([...kept, { state, next, kind }]),
    )
  } catch {
    // Without storage the Back button shows the failure page, which offers a retry.
  }
}

/** What became of the request whose answer carried `state`, when this tab dealt with it. */
export function answerFor(
  state: string | null,
): { next: string; kind: AnswerKind } | null {
  if (!state) return null
  const entry = readAnswers().find((candidate) => candidate.state === state)
  return entry ? { next: entry.next, kind: entry.kind } : null
}

/**
 * The person turned the sign-in down by leaving it for the app. Until they ask for one again,
 * a page that needs a session shows its sign-in prompt instead of sending them back to Keycloak,
 * on a reload too.
 */
export function decline(): void {
  try {
    sessionStorage.setItem(declinedKey, '1')
  } catch {
    // Without storage a reload asks Keycloak again.
  }
}

export function declined(): boolean {
  try {
    return sessionStorage.getItem(declinedKey) === '1'
  } catch {
    return false
  }
}

export function clearDeclined(): void {
  try {
    sessionStorage.removeItem(declinedKey)
  } catch {
    // Nothing stored, nothing to clear.
  }
}
