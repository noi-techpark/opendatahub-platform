import { isLocale, type Locale } from './locales.ts'

export const storageKey = 'opendatahub.locale'

export interface LocaleStorage {
  read(): Locale | null
  write(locale: Locale): void
}

/**
 * The choice lives in `localStorage` under one key. Reading the property or the item can throw
 * (blocked site data, private windows) and the page must work without it, so every access is
 * guarded and a failure means "no choice stored".
 */
export function browserLocaleStorage(
  storage: () => Storage = () => window.localStorage,
): LocaleStorage {
  return {
    read() {
      try {
        const value = storage().getItem(storageKey)
        return isLocale(value) ? value : null
      } catch {
        return null
      }
    },
    write(locale) {
      try {
        storage().setItem(storageKey, locale)
      } catch {
        // The choice then lasts until the page is left.
      }
    },
  }
}
