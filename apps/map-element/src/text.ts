import {
  defaultLocale,
  mapElementMessages,
  matchLocale,
} from '@opendatahub/i18n'
import type { Locale } from '@opendatahub/i18n'

export type MapText = (typeof mapElementMessages)['en']

/** The language the element declares, else the page's, else the browser's, else English. */
export function resolveLanguage(
  declared: string | null | undefined,
  browserLanguages: readonly string[] = [],
): Locale {
  for (const tag of [declared, ...browserLanguages]) {
    const locale = tag ? matchLocale(tag) : null
    if (locale) return locale
  }
  return defaultLocale
}

export function fill(
  template: string,
  values: Record<string, string | number>,
) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}
