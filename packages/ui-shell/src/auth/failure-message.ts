import type { AuthFailure, AuthFailureCode } from '@opendatahub/auth'
import type { MessageKey } from '@opendatahub/i18n'

const keys: Record<AuthFailureCode, MessageKey> = {
  'answer-mismatch': 'auth.errors.answerMismatch',
  refused: 'auth.errors.refused',
  unreachable: 'auth.errors.unreachable',
  ended: 'auth.errors.ended',
  'popup-blocked': 'auth.errors.popupBlocked',
  'storage-blocked': 'auth.errors.storageBlocked',
  'window-closed': 'auth.errors.windowClosed',
  unexpected: 'auth.errors.unexpected',
}

type Translate = (key: MessageKey, values?: Record<string, unknown>) => string

/** The text for a failure's stable code; Keycloak's own description is used when it gave one. */
export function failureMessage(failure: AuthFailure, t: Translate): string {
  if (failure.code === 'refused' && failure.detail) {
    return t('auth.errors.refusedDetail', { detail: failure.detail })
  }
  return t(keys[failure.code])
}
