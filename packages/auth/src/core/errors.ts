/** Why a sign-in or a token request failed, as a stable code the app maps to its own text. */
export type AuthFailureCode =
  /** The answer on the callback belongs to no request made from this tab. */
  | 'answer-mismatch'
  /** Keycloak refused: `detail` carries its own description when it gave one. */
  | 'refused'
  | 'unreachable'
  /** The session ended while the sign-in was under way. */
  | 'ended'
  | 'popup-blocked'
  | 'storage-blocked'
  /** The sign-in window was closed without an answer. */
  | 'window-closed'
  /** Anything that is not an `AuthError`; `detail` is its message, for the log. */
  | 'unexpected'

/** `message` is for logs and developers; what the person reads is chosen from `code`. */
export class AuthError extends Error {
  readonly code: AuthFailureCode
  readonly detail: string | undefined
  /** Where the person was going, when the sign-in that failed is known; always a safe path. */
  readonly next: string | undefined

  constructor(code: AuthFailureCode, detail?: string, next?: string) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'AuthError'
    this.code = code
    this.detail = detail
    this.next = next
  }
}

export interface AuthFailure {
  code: AuthFailureCode
  detail?: string
  /** Where the failed sign-in was meant to lead, for a retry to return to. */
  next?: string
}

export function failureOf(error: unknown): AuthFailure {
  if (error instanceof AuthError) {
    return {
      code: error.code,
      ...(error.detail ? { detail: error.detail } : {}),
      ...(error.next ? { next: error.next } : {}),
    }
  }
  return {
    code: 'unexpected',
    detail: error instanceof Error ? error.message : String(error),
  }
}
