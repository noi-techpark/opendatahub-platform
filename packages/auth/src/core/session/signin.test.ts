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
