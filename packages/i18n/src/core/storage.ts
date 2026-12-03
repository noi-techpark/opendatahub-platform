import { isLocale, type Locale } from './locales.ts'

export const storageKey = 'opendatahub.locale'

/**
 * `chosen` is what an anonymous visitor picked in this browser; `account` is the language of the
 * signed-in person, written by `adopt` and by their switches, so a reload renders in it at once
 * and so sign-out can drop it without touching the anonymous choice.
 */
export type LocaleSlot = 'chosen' | 'account'

export interface LocaleStorage {
  read(slot: LocaleSlot): Locale | null
  write(slot: LocaleSlot, locale: Locale): void
  clear(slot: LocaleSlot): void
}

/**
 * A cookie shared by the apps of one domain, which holds the signed-in person's language and is
 * owned by the sign-in it names: set when they sign in or switch, cleared at sign-out. The shell
 * passes the language jar of `sharedCookies`.
 */
export interface LanguageCookie {
  get(): string | null
  set(value: string): void
  clear(): void
}

function fromCookie(cookie: LanguageCookie): Locale | null {
  const value = cookie.get()
  return isLocale(value) ? value : null
}

/**
 * The anonymous choice lives in `localStorage`, under one key. The account's language lives in
 * `accountCookie`; without one it lasts as long as the page. Reading the property or the item can
 * throw (blocked site data, private windows) and the page must work without it, so every access
 * is guarded and a failure means "nothing stored".
 */
export function browserLocaleStorage(
  storage: () => Storage = () => window.localStorage,
  accountCookie?: LanguageCookie,
): LocaleStorage {
  let account: Locale | null = null
  return {
    read(slot) {
      if (slot === 'account') {
        return accountCookie ? fromCookie(accountCookie) : account
      }
      try {
        const value = storage().getItem(storageKey)
        return isLocale(value) ? value : null
      } catch {
        return null
      }
    },
    write(slot, locale) {
      if (slot === 'account') {
        account = locale
        accountCookie?.set(locale)
        return
      }
      try {
        storage().setItem(storageKey, locale)
      } catch {
        // The choice then lasts until the page is left.
      }
    },
    clear(slot) {
      if (slot === 'account') {
        account = null
        accountCookie?.clear()
        return
      }
      try {
        storage().removeItem(storageKey)
      } catch {
        // Nothing stored that could be cleared.
      }
    },
  }
}
