import { messages } from '@opendatahub/i18n'
import type { Translate } from './binding-text.ts'

/**
 * English text for the helpers that other areas of the app still call without a translator.
 */
export const english: Translate = (key, values = {}) => {
  let node: unknown = messages.en
  for (const part of key.split('.'))
    node = (node as Record<string, unknown> | undefined)?.[part]
  const text = typeof node === 'string' ? node : key
  return text.replace(/\{(\w+)\}/g, (_, name: string) =>
    String(values[name] ?? ''),
  )
}
