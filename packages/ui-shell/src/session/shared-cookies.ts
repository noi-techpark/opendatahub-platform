import type { AppConfig } from '@opendatahub/config'

/** A cookie of the pair: `get` is null when it is not set or not believed. */
export interface CookieJar {
  get(): string | null
  set(value: string): void
  clear(): void
}

export interface SharedCookies {
  /** The nonce of the sign-in that is probably alive; a session cookie, gone with the browser. */
  session: CookieJar
  /** The signed-in person's language, owned by the sign-in whose nonce it carries. */
  language: CookieJar
}

const sessionName = 'opendatahub-session'
const languageName = 'opendatahub-language'
const nonceShape = /^[A-Za-z0-9_-]{16,}$/

interface CookieDocument {
  cookie: string
}

function jar(
  name: string,
  domain: string | undefined,
  page: CookieDocument,
  secure: boolean,
): CookieJar {
  const attributes = [
    'Path=/',
    'SameSite=Lax',
    ...(domain ? [`Domain=${domain}`] : []),
    ...(secure ? ['Secure'] : []),
  ]
  const write = (value: string, expiry: string[]) => {
    try {
      page.cookie = [
        `${name}=${encodeURIComponent(value)}`,
        ...attributes,
        ...expiry,
      ].join('; ')
    } catch {
      // Without cookies the apps start from what each remembers for itself.
    }
  }
  return {
    get() {
      try {
        for (const entry of page.cookie.split('; ')) {
          const at = entry.indexOf('=')
          if (entry.slice(0, at) === name) {
            return decodeURIComponent(entry.slice(at + 1))
          }
        }
      } catch {
        // No readable cookies, no hint.
      }
      return null
    },
    // No Max-Age: like Keycloak's own cookies, these end with the browser.
    set: (value) => write(value, []),
    clear: () => write('', ['Max-Age=0']),
  }
}

/**
 * The two cookies the apps of one environment share on `cookieDomain`, so an app a person has not
 * opened yet starts in their language and expects their session. The session cookie holds a
 * random nonce made at each sign-in, which names nobody; the language cookie carries that nonce
 * and is read only while it is the session cookie's, so a language is never taken for another
 * sign-in's. Any app of the domain, store widget origins included, can read and write them.
 * Not HttpOnly: the apps read them before they make any request.
 */
export function sharedCookies(
  config: Pick<AppConfig, 'cookieDomain'>,
  page: CookieDocument = document,
  secure: boolean = window.location.protocol === 'https:',
): SharedCookies {
  const raw = jar(sessionName, config.cookieDomain, page, secure)
  const language = jar(languageName, config.cookieDomain, page, secure)
  // Anything that is not a nonce, a forged `1` for instance, is no hint.
  const nonce = () => {
    const value = raw.get()
    return value !== null && nonceShape.test(value) ? value : null
  }
  return {
    session: { ...raw, get: nonce },
    language: {
      get() {
        const owner = nonce()
        const value = language.get()
        const at = value?.indexOf('.') ?? -1
        if (owner === null || value === null || at < 0) return null
        return value.slice(0, at) === owner ? value.slice(at + 1) : null
      },
      set(locale) {
        const owner = nonce()
        if (owner !== null) language.set(`${owner}.${locale}`)
      },
      clear: language.clear,
    },
  }
}
