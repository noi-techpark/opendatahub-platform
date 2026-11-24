import type { MessageKey } from '@opendatahub/i18n'

export type Translate = (
  key: MessageKey,
  values?: Record<string, unknown>,
) => string

// The words an error has in the messages, with the values they name.
export interface EditMessage {
  key: MessageKey
  params?: Record<string, string | number>
}

export interface Sayable {
  message: string
  say?: EditMessage
}

// The error in the person's language; the English `message` stays for logs and tests.
export function sayError(error: Sayable, t: Translate): string {
  return error.say ? t(error.say.key, error.say.params) : error.message
}
