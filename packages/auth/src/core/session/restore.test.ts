import { afterEach, describe, expect, it, vi } from 'vitest'
import { harness, jwt, tokenResponse } from '../../../test/support.ts'

afterEach(() => {
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function reloaded() {
  await harness().signInWith(tokenResponse(jwt()))
  const context = harness()
  context.network.mockResolvedValue(new Response(null))
  return context
}

describe('a sign-in in flight', () => {
  it('is pending from the redirect to Keycloak until the answer is completed', async () => {
    const context = harness()
    expect(context.session.signInPending()).toBe(false)
    await context.session.resume('/here')
    expect(context.session.canResume()).toBe(false)
    expect(context.session.signInPending()).toBe(true)
  })

  it('is no longer pending once the answer was completed', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    expect(context.session.signInPending()).toBe(false)
  })
})

describe('after a reload', () => {
  it('resumes from a marker, never from stored tokens, with prompt=none', async () => {
    const { session, navigate } = await reloaded()
    expect(session.canResume()).toBe(true)
    expect(await session.restore('/here?x=1')).toBe(true)
    const target = new URL(navigate.mock.calls[0]![0])
    expect(target.searchParams.get('prompt')).toBe('none')
    expect(session.signedIn.get()).toBe(false)
    expect(
      JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!),
    ).toMatchObject({ next: '/here?x=1', silent: true })
  })

  it('does nothing without a marker, or once the person signed out', async () => {
    const first = harness()
    expect(await first.session.restore()).toBe(false)
    await first.signInWith(tokenResponse(jwt()))
    first.session.signOut()
    expect(await harness().session.restore()).toBe(false)
  })

  it('completes the silent sign-in with the session Keycloak still holds', async () => {
    const context = await reloaded()
    await context.session.restore('/back')
    const state = new URL(context.navigate.mock.calls[0]![0]).searchParams.get(
      'state',
    )!
    context.network.mockResolvedValueOnce(
      tokenResponse(jwt({ preferred_username: 'again' })),
    )
    const next = await context.session.completeLogin(
      new URLSearchParams({ code: 'c', state }),
    )
    expect(next).toBe('/back')
    expect(context.session.user.get()).toBe('again')
    expect(context.session.canResume()).toBe(false)
  })

  it('leaves the tab signed out and says so when Keycloak does not answer', async () => {
    vi.useFakeTimers()
    const first = harness()
    await first.signInWith(tokenResponse(jwt()))
    const context = harness()
    context.network.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          )
        }),
    )
    const result = context.session.restore('/back')
    await vi.advanceTimersByTimeAsync(4_100)
    expect(await result).toBe(false)
    expect(context.navigate).not.toHaveBeenCalled()
    expect(context.session.notice.get()).toEqual({ code: 'unreachable' })
    expect(context.session.canResume()).toBe(false)
  })
})

describe('a reload that must not start another sign-in', () => {
  it('does not resume over a session the tab holds', async () => {
    const context = await reloaded()
    await context.signInWith(tokenResponse(jwt()))
    context.network.mockClear()
    expect(await context.session.resume()).toBe(false)
    expect(await context.session.restore()).toBe(false)
    expect(context.network).not.toHaveBeenCalled()
    expect(context.session.signedIn.get()).toBe(true)
  })

  it('never resumes on the callback path', async () => {
    const context = await reloaded()
    window.history.replaceState(null, '', '/auth/callback?code=c&state=s')
    expect(context.session.canResume()).toBe(true)
    expect(await context.session.restore()).toBe(false)
    expect(await context.session.resume()).toBe(false)
    expect(context.navigate).not.toHaveBeenCalled()
  })

  it('follows the callback path the session was given', async () => {
    await harness().signInWith(tokenResponse(jwt()))
    const context = harness({ callbackPath: '/admin/auth/callback' })
    window.history.replaceState(null, '', '/admin/auth/callback/?error=x')
    expect(await context.session.restore()).toBe(false)
    expect(context.navigate).not.toHaveBeenCalled()
  })

  it('forgets the marker before leaving, so only an adopted sign-in sets it again', async () => {
    const context = await reloaded()
    expect(await context.session.restore('/back')).toBe(true)
    expect(sessionStorage.getItem('opendatahub-oidc-session')).toBeNull()
    expect(await context.session.restore('/back')).toBe(false)
    expect(context.navigate).toHaveBeenCalledOnce()
  })
})

describe('coming back from a sign-in that was not completed', () => {
  it('does not send the person to Keycloak again, and forgets the unanswered sign-in', async () => {
    const context = harness()
    await context.session.signIn('/here')
    context.navigate.mockClear()
    expect(context.session.signInPending()).toBe(true)
    expect(await context.session.resume('/here')).toBe(false)
    expect(context.navigate).not.toHaveBeenCalled()
    expect(context.network).not.toHaveBeenCalled()
    expect(context.session.signInPending()).toBe(false)
    expect(context.session.signedIn.get()).toBe(false)
  })

  it('does not restore a session over it either', async () => {
    const first = await reloaded()
    await first.session.signIn('/here')
    first.navigate.mockClear()
    expect(await first.session.restore('/here')).toBe(false)
    expect(first.navigate).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('opendatahub-oidc-session')).toBeNull()
  })

  it('still resumes when only a silent request was left unanswered', async () => {
    const context = harness()
    context.network.mockResolvedValue(new Response(null))
    expect(await context.session.resume('/here')).toBe(true)
    expect(await context.session.resume('/here')).toBe(true)
    expect(context.navigate).toHaveBeenCalledTimes(2)
  })
})

describe('a tab that turned the sign-in down', () => {
  async function declinedTab() {
    const first = harness()
    await first.session.signIn('/here')
    expect(await first.session.resume('/here')).toBe(false)
    return first
  }

  it('is not sent to Keycloak by a later resume, nor after a reload', async () => {
    const context = await declinedTab()
    context.navigate.mockClear()
    context.network.mockResolvedValue(new Response(null))
    expect(await context.session.resume('/here')).toBe(false)
    expect(await context.session.resume('/other')).toBe(false)
    const reloadedTab = harness()
    reloadedTab.network.mockResolvedValue(new Response(null))
    expect(await reloadedTab.session.resume('/here')).toBe(false)
    expect(reloadedTab.navigate).not.toHaveBeenCalled()
    expect(context.navigate).not.toHaveBeenCalled()
  })

  it('is asked again once the person signs in or registers', async () => {
    for (const ask of ['signIn', 'register'] as const) {
      sessionStorage.clear()
      const context = await declinedTab()
      await context.session[ask]('/here')
      sessionStorage.removeItem('opendatahub-oidc-flow')
      context.network.mockResolvedValue(new Response(null))
      expect(await context.session.resume('/here')).toBe(true)
    }
  })

  it('is asked again once a sign-in is adopted', async () => {
    await declinedTab()
    await harness().signInWith(tokenResponse(jwt()))
    const reloadedTab = harness()
    reloadedTab.network.mockResolvedValue(new Response(null))
    expect(await reloadedTab.session.restore('/here')).toBe(true)
  })

  it('is declined by signing out, so the next page shows the prompt instead of Keycloak', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    context.session.signOut()
    context.navigate.mockClear()
    context.network.mockResolvedValue(new Response(null))
    expect(await context.session.resume('/')).toBe(false)
    expect(context.navigate).not.toHaveBeenCalled()
    await context.session.signIn('/')
    sessionStorage.removeItem('opendatahub-oidc-flow')
    expect(await context.session.resume('/')).toBe(true)
  })

  it('keeps restoring a session Keycloak may hold when the Back button meets a used answer', async () => {
    const first = harness()
    await first.signInWith(tokenResponse(jwt()), '/profile')
    const state = (
      JSON.parse(sessionStorage.getItem('opendatahub-oidc-answered')!) as {
        state: string
      }[]
    )[0]!.state
    const reloadedTab = harness()
    reloadedTab.network.mockResolvedValue(new Response(null))
    await expect(
      reloadedTab.session.completeLogin(new URLSearchParams({ state })),
    ).rejects.toMatchObject({ name: 'NothingToComplete' })
    expect(await reloadedTab.session.restore('/profile')).toBe(true)
  })
})
