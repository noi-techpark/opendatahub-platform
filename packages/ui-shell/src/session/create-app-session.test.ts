import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppSession } from './create-app-session.ts'

afterEach(() => {
  document.cookie.split('; ').forEach((entry) => {
    document.cookie = `${entry.split('=')[0]}=; Max-Age=0; Path=/`
  })
  localStorage.clear()
  sessionStorage.clear()
  document.documentElement.removeAttribute('lang')
  vi.restoreAllMocks()
})

const config = {
  environment: 'local',
  badge: 'LOCAL',
  robots: 'noindex',
  catalogApiUrl: 'http://catalog.localhost:8800',
  iamUrl: 'http://account.localhost:8800',
  keycloak: {
    url: 'http://auth.localhost:8800/auth',
    realm: 'noi',
    clientId: 'opendatahub-console',
    issuer: 'http://auth.localhost:8800/auth/realms/noi',
  },
  appUrls: {
    discovery: 'http://discovery.localhost:8800',
    console: 'http://console.localhost:8800',
    backoffice: 'http://backoffice.localhost:8800',
    website: 'http://website.localhost:8800',
  },
  docsUrl: 'https://docs.opendatahub.com',
  helpEmail: 'help@opendatahub.com',
  ssoTimeoutMs: 4_000,
} as const

describe('createAppSession', () => {
  it('starts signed out, in the anonymous language, when there is no hint', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de'])
    document.cookie = 'opendatahub-language=it; Path=/'
    const { session, controller } = createAppSession(config, {
      announceUnreachable: true,
    })
    expect(session.status.get()).toBe('signed-out')
    expect(controller.get()).toBe('de')
  })

  it('starts checking, in the language of the shared cookie, when a hint is there', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de'])
    document.cookie = 'opendatahub-session=bm9uY2Utb2YtdGhpcy1zaWduLWlu; Path=/'
    document.cookie =
      'opendatahub-language=bm9uY2Utb2YtdGhpcy1zaWduLWlu.it; Path=/'
    const { session, controller } = createAppSession(config, {
      announceUnreachable: true,
    })
    expect(session.status.get()).toBe('checking')
    expect(controller.get()).toBe('it')
    expect(document.documentElement.lang).toBe('it')
  })

  it('asks Keycloak when told to, with the notice only for an app that shows it', () => {
    for (const announce of [true, false]) {
      const { session, checkSession } = createAppSession(config, {
        announceUnreachable: announce,
      })
      const check = vi
        .spyOn(session, 'checkSso')
        .mockResolvedValue('signed-out')
      checkSession()
      expect(check).toHaveBeenCalledExactlyOnceWith({ announce })
    }
  })

  it('asks once the page has loaded without a hint, so a Keycloak that hangs does not hold the load event, and at once with one', () => {
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading')
    const plain = createAppSession(config, { announceUnreachable: true })
    const waiting = vi
      .spyOn(plain.session, 'checkSso')
      .mockResolvedValue('signed-out')
    plain.checkSession()
    expect(waiting).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('load'))
    expect(waiting).toHaveBeenCalledOnce()

    document.cookie = 'opendatahub-session=bm9uY2Utb2YtdGhpcy1zaWduLWlu; Path=/'
    const hinted = createAppSession(config, { announceUnreachable: true })
    const now = vi
      .spyOn(hinted.session, 'checkSso')
      .mockResolvedValue('signed-out')
    hinted.checkSession()
    expect(now).toHaveBeenCalledOnce()
  })

  it('clears the hint at sign-out', async () => {
    document.cookie = 'opendatahub-session=bm9uY2Utb2YtdGhpcy1zaWduLWlu; Path=/'
    const { session } = createAppSession(config, { announceUnreachable: true })
    session.signOut()
    expect(document.cookie).not.toContain('bm9uY2Utb2YtdGhpcy1zaWduLWlu')
  })

  describe('the language cookie of a sign-in that is held', () => {
    const jwt = () => {
      const encode = (value: unknown) =>
        btoa(JSON.stringify(value)).replaceAll('=', '')
      return `${encode({ alg: 'none' })}.${encode({ sub: 'u1', preferred_username: 'ana' })}.sig`
    }

    async function signedIn() {
      const network = vi.fn<typeof fetch>(async () =>
        Response.json({ access_token: jwt(), expires_in: 300, id_token: 'id' }),
      )
      const app = createAppSession(config, {
        announceUnreachable: true,
        session: { fetch: network, navigate: () => {} },
      })
      await app.session.signIn('/')
      const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
      await app.session.completeLogin(
        new URLSearchParams({ code: 'c', state: flow.state }),
      )
      return app
    }

    it('is written while the cookie names that sign-in', async () => {
      const { controller, session } = await signedIn()
      controller.signIn()
      controller.adopt('de')
      expect(document.cookie).toContain(`${session.heldHint()}.de`)
    })

    it('is not written once another sign-in has made the cookie its own', async () => {
      const { controller } = await signedIn()
      document.cookie =
        'opendatahub-session=bm9uY2Utb2YtYS1zaWduLWluLW1hZGUtc2luY2U; Path=/'
      controller.signIn()
      controller.adopt('de')
      expect(document.cookie).not.toContain('.de')
    })
  })
})
