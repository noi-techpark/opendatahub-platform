import { IamError } from '@opendatahub/api'
import type { MessageKey } from '@opendatahub/i18n'

const byCode: Record<string, MessageKey> = {
  invalid_current_password: 'console.profile.errors.wrongPassword',
  invalid_name: 'console.profile.errors.invalidName',
  invalid_email: 'console.profile.errors.invalidEmail',
  invalid_password: 'console.profile.errors.samePassword',
  password_policy: 'console.profile.errors.policy',
  password_not_set: 'console.profile.errors.notManaged',
  rate_limited: 'console.profile.errors.rateLimited',
  mail_unavailable: 'console.profile.errors.mailUnavailable',
  account_unavailable: 'console.profile.errors.unavailable',
  invalid_token: 'console.profile.errors.invalidLink',
  email_taken: 'console.profile.errors.emailTaken',
}

/**
 * The message for a failed account change. IAM's own text is English only and never shown, with
 * one exception the form shows beside this message: the backend's explanation of a refused
 * password, which only the backend can word.
 */
export function accountErrorKey(error: unknown): MessageKey {
  if (!(error instanceof IamError)) return 'common.errors.network'
  const known = byCode[error.code]
  if (known) return known
  if (error.status === 401) return 'common.errors.unauthorized'
  if (error.status >= 500) return 'common.errors.server'
  return 'console.profile.errors.failed'
}

/** The backend's own words, for the one failure that carries them. */
export function backendExplanation(error: unknown): string | undefined {
  return error instanceof IamError && error.code === 'password_policy'
    ? error.message
    : undefined
}
