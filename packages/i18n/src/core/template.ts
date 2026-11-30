import { defaultLocale, type Locale } from './locales.ts'
import { messages, type MessageKey } from './messages.ts'

/**
 * A message exactly as written, `{name}` placeholders included, for a library that fills them in
 * itself (the design system's map, chart and filter labels). `t` would replace every placeholder
 * it is not given with an empty string.
 *
 * The message is read as plain text, not as vue-i18n syntax: such a message is a single form.
 * A library that chooses between plural forms itself takes one label per form (`valueOne`,
 * `valueOther`), so each form is its own message; none uses a `|` list.
 */
export function messageTemplate(locale: Locale, key: MessageKey): string {
  const text = read(messages[locale], key) ?? read(messages[defaultLocale], key)
  if (text === undefined) throw new Error(`No message: ${key}`)
  return text
}

function read(tree: unknown, key: string): string | undefined {
  let node = tree
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}
