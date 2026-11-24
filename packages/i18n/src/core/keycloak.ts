import type { Locale } from './locales.ts'

/** The `ui_locales` value that makes Keycloak open its pages in the app's locale. */
export function uiLocales(locale: Locale): string {
  return locale
}
