import type { MessageKey } from '@opendatahub/i18n'

export type Translate = (
  key: MessageKey,
  values?: Record<string, unknown>,
) => string
