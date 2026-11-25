import { messages } from '@opendatahub/i18n'
import type { Translate } from '../src/components/pipelines/bindings/binding-text.ts'

/** The messages in English without a component, for the pure helpers' tests. */
export const english: Translate = (key, values = {}) => {
  let node: unknown = messages.en
  for (const part of key.split('.'))
    node = (node as Record<string, unknown> | undefined)?.[part]
  const text = typeof node === 'string' ? node : key
  return text.replace(/\{(\w+)\}/g, (_, name: string) =>
    String(values[name] ?? ''),
  )
}
