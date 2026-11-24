import { isLocale, type Locale } from './locales.ts'

export const storageKey = 'opendatahub.locale'
export const accountStorageKey = 'opendatahub.locale.account'
export const subjectStorageKey = 'opendatahub.locale.subject'

/**
 * `chosen` is what an anonymous visitor picked in this browser; `account` is the language of the
 * signed-in person, written by `adopt` and by their switches, so a reload renders in it at once
 * and so sign-out can drop it without touching the anonymous choice.
 */
export type LocaleSlot = 'chosen' | 'account'

export interface LocaleStorage {
  read(slot: LocaleSlot): Locale | null
  write(slot: LocaleSlot, locale: Locale): void
  /** Clearing the account slot clears its subject as well. */
  clear(slot: LocaleSlot): void
  /** Whose language the account slot holds; a language of another person is never honoured. */
  readSubject(): string | null
  writeSubject(subject: string): void
}

const keys: Record<LocaleSlot, string> = {
  chosen: storageKey,
  account: accountStorageKey,
}

/**
 * The slots live in `localStorage`, one key each. Reading the property or the item can throw
 * (blocked site data, private windows) and the page must work without it, so every access is
 * guarded and a failure means "nothing stored".
 */
export function browserLocaleStorage(
  storage: () => Storage = () => window.localStorage,
): LocaleStorage {
  return {
    read(slot) {
      try {
        const value = storage().getItem(keys[slot])
        return isLocale(value) ? value : null
      } catch {
        return null
      }
    },
    write(slot, locale) {
      try {
        storage().setItem(keys[slot], locale)
      } catch {
        // The choice then lasts until the page is left.
      }
    },
    clear(slot) {
      try {
        storage().removeItem(keys[slot])
        if (slot === 'account') storage().removeItem(subjectStorageKey)
      } catch {
        // Nothing stored that could be cleared.
      }
    },
    readSubject() {
      try {
        return storage().getItem(subjectStorageKey)
      } catch {
        return null
      }
    },
    writeSubject(subject) {
      try {
        storage().setItem(subjectStorageKey, subject)
      } catch {
        // The language then lasts until the page is left.
      }
    },
  }
}
