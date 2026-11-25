import type { MessageKey } from '@opendatahub/i18n'

export type Translate = (
  key: MessageKey,
  values?: Record<string, unknown>,
) => string

// A refusal or a hint a helper found: the key of its text and the values to put in it.
export interface Issue {
  key: MessageKey
  values?: Record<string, unknown>
}

export function issueText(t: Translate, issue: Issue): string {
  return t(issue.key, issue.values)
}
