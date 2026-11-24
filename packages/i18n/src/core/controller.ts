import { locales, type Locale } from './locales.ts'
import { negotiateLocale } from './negotiate.ts'
import { browserLocaleStorage, type LocaleStorage } from './storage.ts'

export interface LocaleOptions {
  storage?: LocaleStorage
  /** Defaults to `navigator.languages`. */
  languages?: readonly string[]
  /** Where `lang` is set. Defaults to the page's document; an explicit `null` sets none. */
  document?: Pick<Document, 'documentElement'> | null
}

export interface LocaleController {
  readonly available: readonly Locale[]
  get(): Locale
  /**
   * The person switches language. An anonymous choice is kept in this browser; a signed-in
   * person's is kept apart from it and dropped at sign-out. Both are what a reload starts from.
   * When it changes the locale, `onChange` hears it; signed in, that is the shell's cue to write
   * it to IAM.
   */
  set(locale: Locale): void
  /**
   * A session exists for `subject`, before IAM has answered. From here on a `set` counts as the
   * signed-in person's switch and outranks a later `adopt`. A language kept in this browser for
   * another person is dropped; one kept for this person stays, so a reload does not flicker.
   */
  signIn(subject: string): void
  /**
   * The signed-in person's IAM preference (`null`: none saved), once IAM has answered. It outranks
   * the anonymous choice, is kept in this browser until sign-out, and never reaches `onChange`. It is
   * ignored when the person switched since `signIn()`, because that switch is fresher, and when
   * nobody is signed in, because the load that produced it belongs to a session that ended.
   */
  adopt(remote: Locale | null): void
  /**
   * Sign-out, or another person signing in: the signed-in person's language is dropped, so the
   * anonymous choice (else the browser's language) applies again.
   */
  release(): void
  /**
   * Reports the current locale to `onChange` although it did not change, for the settings page
   * to save a preference IAM does not hold yet.
   */
  persist(): void
  /** Called when `set` changes the locale; `signedIn` says where it should be saved. */
  onChange(
    listener: (locale: Locale, change: { signedIn: boolean }) => void,
  ): () => void
  /** Called when the current locale becomes another one, whatever the cause. */
  subscribe(listener: (locale: Locale) => void): () => void
}

/**
 * The locale is the signed-in person's IAM preference, else the anonymous choice kept in this
 * browser, else the first of `navigator.languages` that is offered, else English.
 */
export function createLocale(options: LocaleOptions = {}): LocaleController {
  const storage = options.storage ?? browserLocaleStorage()
  const page =
    'document' in options && options.document !== undefined
      ? options.document
      : typeof document === 'undefined'
        ? null
        : document
  const subscribers = new Set<(locale: Locale) => void>()
  const switchers = new Set<
    (locale: Locale, change: { signedIn: boolean }) => void
  >()
  let signedIn = false
  let switched = false
  let remote: Locale | null = null
  // Kept beside the storage so a browser that refuses to store still honours the choice.
  let local = storage.read('chosen')
  let account = storage.read('account')
  // Whose language `account` is: a reload may keep it for the person who is restored, nobody else.
  let accountSubject = storage.readSubject()
  let subject: string | null = null

  function resolve(): Locale {
    return negotiateLocale({
      chosen: remote ?? account ?? local,
      languages:
        options.languages ??
        (typeof navigator === 'undefined' ? [] : navigator.languages),
    })
  }

  let current = resolve()
  setLang(current)

  function setLang(locale: Locale): void {
    page?.documentElement.setAttribute('lang', locale)
  }

  function keepForAccount(locale: Locale): void {
    account = locale
    accountSubject = subject
    storage.write('account', locale)
    if (subject !== null) storage.writeSubject(subject)
  }

  function keep(locale: Locale): void {
    if (signedIn) {
      keepForAccount(locale)
    } else {
      // An anonymous choice outranks a language left behind by a session that lapsed.
      forgetAccount()
      local = locale
      storage.write('chosen', locale)
    }
  }

  function forgetAccount(): void {
    account = null
    accountSubject = null
    storage.clear('account')
  }

  function refresh(): void {
    const next = resolve()
    if (next === current) return
    current = next
    setLang(next)
    for (const listener of subscribers) listener(next)
  }

  function report(locale: Locale): void {
    for (const listener of switchers) listener(locale, { signedIn })
  }

  return {
    available: locales,
    get: () => current,
    set(locale) {
      const changed = locale !== current
      if (signedIn && changed) {
        switched = true
        remote = locale
      }
      keep(locale)
      refresh()
      if (changed) report(locale)
    },
    signIn(who) {
      if (signedIn) return
      signedIn = true
      switched = false
      subject = who
      if (account !== null && accountSubject !== who) {
        forgetAccount()
        refresh()
      }
    },
    adopt(preference) {
      if (!signedIn || switched) return
      remote = preference
      if (preference) {
        keepForAccount(preference)
      } else {
        forgetAccount()
      }
      refresh()
    },
    release() {
      signedIn = false
      switched = false
      subject = null
      remote = null
      forgetAccount()
      refresh()
    },
    persist() {
      report(current)
    },
    onChange(listener) {
      switchers.add(listener)
      return () => switchers.delete(listener)
    },
    subscribe(listener) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
  }
}
