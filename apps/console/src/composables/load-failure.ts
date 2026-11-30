import { IamError } from '@opendatahub/api'
import type { MessageKey } from '@opendatahub/i18n'

/**
 * Why a read from IAM failed: it never arrived (`network`), IAM refused or failed it (`http`,
 * with `status` and IAM's error `code`), or its answer was not JSON (`parse`).
 */
export type LoadFailure =
  | { kind: 'network'; detail: string }
  | { kind: 'http'; status: number; code: string; detail: string }
  | { kind: 'parse'; detail: string }
  | { kind: 'unknown'; detail: string }

/** fetch rejects with a TypeError when nothing came back; `Response.json()` with a SyntaxError. */
export function loadFailureOf(error: unknown): LoadFailure {
  const message = error instanceof Error ? error.message : String(error)
  if (error instanceof IamError) {
    return {
      kind: 'http',
      status: error.status,
      code: error.code,
      detail: `HTTP ${error.status} ${error.code}: ${error.message}`,
    }
  }
  if (error instanceof SyntaxError) return { kind: 'parse', detail: message }
  if (error instanceof TypeError) return { kind: 'network', detail: message }
  return { kind: 'unknown', detail: message }
}

/** A 401 that reached the page means the session could not renew; it may come back by itself. */
export function isSessionFailure(failure: LoadFailure | null): boolean {
  return failure?.kind === 'http' && failure.status === 401
}

export function loadFailureKey(failure: LoadFailure): MessageKey {
  switch (failure.kind) {
    case 'network':
      return 'console.loadFailure.network'
    case 'parse':
      return 'console.loadFailure.parse'
    case 'unknown':
      return 'console.loadFailure.other'
    case 'http':
      if (failure.status === 401) return 'console.loadFailure.session'
      if (failure.status === 403) return 'console.loadFailure.forbidden'
      if (failure.status >= 500) return 'console.loadFailure.server'
      return 'console.loadFailure.other'
  }
}
