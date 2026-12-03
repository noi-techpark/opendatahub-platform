import {
  createSession,
  sessionOptions,
  type SessionOptions,
} from '@opendatahub/auth'
import type { AppConfig } from '@opendatahub/config'
import {
  browserLocaleStorage,
  createLocale,
  uiLocales,
} from '@opendatahub/i18n'
import { createIdentity } from '@opendatahub/identity'
import { sharedCookies } from './shared-cookies.ts'

export interface AppSessionOptions {
  /** Whether a Keycloak that does not answer shows the session's notice: not for a public page. */
  announceUnreachable: boolean
  /** Test seams for the session. */
  session?: Partial<SessionOptions>
}

/**
 * What every app wires the same way: the locale, which starts from the shared language cookie
 * while a hint says a session is alive, the session with its hint cookie, and the identity.
 * Call `checkSession()` once the app is mounted; nothing waits for it.
 */
export function createAppSession(
  config: AppConfig,
  { announceUnreachable, session: overrides }: AppSessionOptions,
) {
  const cookies = sharedCookies(config)
  // The language cookie is written for the sign-in that is held; if another app of the domain has
  // made another since, its nonce is the cookie's and this page's switch is not its language.
  const ownsCookie = () =>
    session.heldHint() === null || session.heldHint() === cookies.session.get()
  const language = {
    ...cookies.language,
    set: (value: string) => {
      if (ownsCookie()) cookies.language.set(value)
    },
  }
  const controller = createLocale({
    storage: browserLocaleStorage(undefined, language),
  })
  const session = createSession(
    sessionOptions(config, {
      hint: cookies.session,
      authorizeParams: () => ({ ui_locales: uiLocales(controller.get()) }),
      ...overrides,
    }),
  )
  const identity = createIdentity({ session, config })
  return {
    controller,
    session,
    identity,
    /**
     * Asks Keycloak, in a hidden frame, whether a session is alive; the page stays as it is. With a
     * hint it asks at once, for the page is drawn on it. Without, nothing waits on the answer, and
     * a Keycloak that hangs must not hold the page's load event (the tab's spinner), so it asks
     * once the page has loaded.
     */
    checkSession(): void {
      const ask = () => void session.checkSso({ announce: announceUnreachable })
      if (
        session.status.get() === 'checking' ||
        document.readyState === 'complete'
      ) {
        ask()
      } else {
        window.addEventListener('load', ask, { once: true })
      }
    },
  }
}
