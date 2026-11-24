import { messages, type MessageKey } from '@opendatahub/i18n'

export type Translate = (
  key: MessageKey,
  values?: Record<string, unknown>,
) => string

// For callers outside a component that have no translator to hand; components pass their own `t`.
export const englishText: Translate = (key, values = {}) => {
  let node: unknown = messages.en
  for (const part of key.split('.'))
    node = (node as Record<string, unknown> | undefined)?.[part]
  if (typeof node !== 'string') return key
  return node.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))
}
