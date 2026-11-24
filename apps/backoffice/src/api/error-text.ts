import type { MessageKey } from '@opendatahub/i18n'
import { ApiError } from './result.ts'

type Translate = (key: MessageKey, values?: Record<string, unknown>) => string

function keyFor(status: number): MessageKey {
  if (status === 401) return 'common.errors.unauthorized'
  if (status === 403) return 'common.errors.forbidden'
  if (status === 404) return 'common.errors.notFound'
  if (status >= 500) return 'common.errors.server'
  return 'common.errors.generic'
}

/** What to show a person about a failed request: the server's own explanation, else a stock one. */
export function errorText(error: unknown, t: Translate): string {
  if (error instanceof ApiError) return error.detail || t(keyFor(error.status))
  if (error instanceof TypeError) return t('common.errors.network')
  return t('common.errors.generic')
}
