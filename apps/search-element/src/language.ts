import { defaultLocale, matchLocale, type Locale } from '@opendatahub/i18n'

/** The language the page declares, else the browser's, else English. */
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
