import { IamError } from '@opendatahub/api'
import type { MessageKey } from '@opendatahub/i18n'

const byCode: Record<string, MessageKey> = {
  name_taken: 'console.tokenForm.errors.nameTaken',
  invalid_name: 'console.tokenForm.errors.nameInvalid',
  invalid_grants: 'console.tokenForm.errors.invalidGrants',
  too_many_tokens: 'console.tokenForm.errors.tooMany',
}

/**
 * The message for a failed IAM call. IAM's own text is English only and never shown: the code
 * picks a message of the person's language, and anything else falls back to the status class.
 */
export function iamErrorKey(error: unknown, fallback: MessageKey): MessageKey {
  if (!(error instanceof IamError)) return 'common.errors.network'
  const known = byCode[error.code]
  if (known) return known
  if (error.status === 401) return 'common.errors.unauthorized'
  if (error.status === 403) return 'common.errors.forbidden'
  if (error.status >= 500) return 'common.errors.server'
  return fallback
}
