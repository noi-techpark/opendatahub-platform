import { afterEach, describe, expect, it, vi } from 'vitest'
import { harness, issuer, jwt, tokenResponse } from '../../../test/support.ts'

afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  vi.restoreAllMocks()
})

const origin = window.location.origin

describe('signing in', () => {
  it('sends the browser to Keycloak with PKCE and returns to where it left', async () => {
    const { session, navigate, signInWith } = harness()
    await session.signIn('/datasets/parking')
    const target = new URL(navigate.mock.calls[0]![0])
    expect(target.origin + target.pathname).toBe(
      `${issuer}/protocol/openid-connect/auth`,
    )
    expect(target.searchParams.get('redirect_uri')).toBe(
      `${origin}/auth/callback`,
    )
    expect(target.searchParams.get('code_challenge_method')).toBe('S256')
    expect(target.searchParams.has('prompt')).toBe(false)

    const next = await signInWith(
      tokenResponse(jwt({ preferred_username: 'bob' })),
      '/datasets/parking',
    )
    expect(next).toBe('/datasets/parking')
    expect(session.signedIn.get()).toBe(true)
    expect(session.user.get()).toBe('bob')
  })

  it('keeps the fragment of where it left in this tab, never in the address Keycloak sees', async () => {
    const link = '/pin#v=1&tool=catalog&kind=map&payload=eyJsYXllcnMiOlsiYSJdfQ'
    const { session, navigate, signInWith } = harness()
    await session.signIn(link)
    expect(navigate.mock.calls[0]![0]).not.toContain('payload')
    const next = await signInWith(tokenResponse(jwt()), link)
    expect(next).toBe(link)
  })

  it('sends the browser to the registration page and returns to where it left', async () => {
    const { session, navigate } = harness()
    await session.register('/datasets')
    const target = new URL(navigate.mock.calls[0]![0])
    expect(target.searchParams.get('prompt')).toBe('create')
    expect(target.searchParams.get('code_challenge_method')).toBe('S256')
  })

  it('adds the authorize parameters, read when the request is made', async () => {
    let locale = 'it'
    const { session, navigate } = harness({
      authorizeParams: () => ({ ui_locales: locale }),
    })
    await session.signIn('/')
    expect(
      new URL(navigate.mock.calls[0]![0]).searchParams.get('ui_locales'),
    ).toBe('it')
    locale = 'de'
    await session.signIn('/')
    expect(
      new URL(navigate.mock.calls[1]![0]).searchParams.get('ui_locales'),
    ).toBe('de')
  })

  it('adds them to the silent restore as well', async () => {
    const { session, network, navigate } = harness({
      authorizeParams: () => ({ ui_locales: 'de' }),
    })
    network.mockResolvedValue(new Response(null))
    await session.resume('/back')
    const target = new URL(navigate.mock.calls[0]![0])
    expect(target.searchParams.get('prompt')).toBe('none')
    expect(target.searchParams.get('ui_locales')).toBe('de')
  })

  it('drops authorize parameters that are not on the allow-list, silent restore included', async () => {
    const { session, network, navigate } = harness({
      authorizeParams: () => ({
        ui_locales: 'de',
        prompt: 'login',
        scope: 'admin',
        foo: 'bar',
      }),
    })
    network.mockResolvedValue(new Response(null))
    await session.resume('/')
    await session.signIn('/')
    const [silent, interactive] = navigate.mock.calls.map(
      ([url]) => new URL(url).searchParams,
    )
    expect(interactive!.get('ui_locales')).toBe('de')
    expect(interactive!.has('prompt')).toBe(false)
    expect(silent!.get('prompt')).toBe('none')
    for (const query of [interactive!, silent!]) {
      expect(query.get('scope')).toBe('openid')
      expect(query.has('foo')).toBe(false)
    }
  })

  it('keeps the tokens in memory only', async () => {
    const access = jwt()
    const { session, signInWith } = harness()
    await signInWith(tokenResponse(access))
    expect(session.accessToken.get()).toBe(access)
    const stored = JSON.stringify({ ...sessionStorage, ...localStorage })
    expect(stored).not.toContain(access)
    expect(stored).not.toContain('refresh-1')
    expect(stored).not.toContain('id-token-1')
    expect(localStorage.length).toBe(0)
  })

  it('uses the callback path and the origin it was given', async () => {
    const { session, navigate } = harness({
      callbackPath: '/admin/auth/callback',
    })
    await session.signIn('/')
    const target = new URL(navigate.mock.calls[0]![0])
    expect(target.searchParams.get('redirect_uri')).toBe(
      `${origin}/admin/auth/callback`,
    )
  })

  it('adopts no session from a token without a subject', async () => {
    const { session, signInWith } = harness()
    await expect(
      signInWith(tokenResponse(jwt({ sub: undefined }))),
    ).rejects.toThrow('subject')
    expect(session.signedIn.get()).toBe(false)
    expect(session.canResume()).toBe(false)
  })

  it('never returns to another origin', async () => {
    const { signInWith } = harness()
    expect(await signInWith(tokenResponse(jwt()), '//evil.example/x')).toBe('/')
  })
})

describe('signing out', () => {
  it('ends the Keycloak session, forgets the page and tells the app', async () => {
    const { session, navigate, signInWith } = harness({ signedOutPath: '/bye' })
    await signInWith(tokenResponse(jwt()))
    const ended = vi.fn()
    session.onEnd(ended)
    session.signOut()
    const target = new URL(navigate.mock.calls.at(-1)![0])
    expect(target.pathname).toBe(
      '/auth/realms/noi/protocol/openid-connect/logout',
    )
    expect(target.searchParams.get('id_token_hint')).toBe('id-token-1')
    expect(target.searchParams.get('post_logout_redirect_uri')).toBe(
      `${origin}/bye`,
    )
    expect(session.signedIn.get()).toBe(false)
    expect(session.accessToken.get()).toBe('')
    expect(session.canResume()).toBe(false)
    expect(ended).toHaveBeenCalledOnce()
  })

  it('does not leave the page when nobody was signed in', () => {
    const { session, navigate } = harness()
    session.signOut()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('stops listening once unsubscribed', async () => {
    const { session, signInWith } = harness()
    await signInWith(tokenResponse(jwt()))
    const ended = vi.fn()
    session.onEnd(ended)()
    session.signOut()
    expect(ended).not.toHaveBeenCalled()
  })
})
