import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  harness,
  jwt,
  rejection,
  tokenResponse,
} from '../../../test/support.ts'
import { SignInRequired } from './callback.ts'

afterEach(() => {
  sessionStorage.clear()
  vi.restoreAllMocks()
})

const origin = window.location.origin

function storeFlow(flow: object) {
  sessionStorage.setItem('opendatahub-oidc-flow', JSON.stringify(flow))
}

async function stateOf(
  context: ReturnType<typeof harness>,
  next = '/',
): Promise<string> {
  await context.session.signIn(next)
  return new URL(context.navigate.mock.calls.at(-1)![0]).searchParams.get(
    'state',
  )!
}

describe('completing a sign-in', () => {
  it('refuses an answer whose state does not match, and one with no request behind it', async () => {
    const { session } = harness()
    storeFlow({ state: 'mine', verifier: 'v', next: '/' })
    await expect(
      session.completeLogin(
        new URLSearchParams({ code: 'c', state: 'theirs' }),
      ),
    ).rejects.toMatchObject({ code: 'answer-mismatch' })
    sessionStorage.clear()
    await expect(
      session.completeLogin(new URLSearchParams({ code: 'c', state: 'mine' })),
    ).rejects.toMatchObject({ code: 'answer-mismatch' })
    expect(session.signedIn.get()).toBe(false)
  })

  it('reports an error answer that belongs to this request', async () => {
    const context = harness()
    const state = await stateOf(context)
    await expect(
      context.session.completeLogin(
        new URLSearchParams({
          state,
          error: 'access_denied',
          error_description: 'Denied',
        }),
      ),
    ).rejects.toMatchObject({ code: 'refused', detail: 'Denied' })
  })

  it('carries where the person was going on every failure of its own request', async () => {
    const context = harness()
    const state = await stateOf(context, '/datasets?q=bus')
    const refused = await rejection(
      context.session.completeLogin(
        new URLSearchParams({ state, error: 'access_denied' }),
      ),
    )
    expect(refused.next).toBe('/datasets?q=bus')

    const second = await stateOf(context, '/tools')
    context.network.mockRejectedValueOnce(new TypeError('offline'))
    const unreachable = await rejection(
      context.session.completeLogin(
        new URLSearchParams({ state: second, code: 'c' }),
      ),
    )
    expect(unreachable.next).toBe('/tools')
  })

  it('has no destination for an answer that belongs to no request', async () => {
    const { session } = harness()
    const mismatch = await rejection(
      session.completeLogin(new URLSearchParams({ code: 'c', state: 'x' })),
    )
    expect(mismatch.next).toBeUndefined()
  })

  it('does not show the text of an error answer that carries no matching state', async () => {
    const context = harness()
    await stateOf(context)
    const forged = (params: Record<string, string>) =>
      rejection(context.session.completeLogin(new URLSearchParams(params)))
    const withoutState = await forged({
      error: 'access_denied',
      error_description: 'Call 555-0100 to unlock your account',
    })
    const wrongState = await forged({
      state: 'forged',
      error: 'access_denied',
      error_description: 'Call 555-0100 to unlock your account',
    })
    expect(withoutState).toMatchObject({ code: 'answer-mismatch' })
    expect(wrongState).toMatchObject({ code: 'answer-mismatch' })
    expect(`${withoutState}${wrongState}`).not.toContain('555-0100')
    expect(withoutState.detail).toBeUndefined()
    expect(wrongState.detail).toBeUndefined()
  })

  it('leaves the resume marker and the pending request alone on an unmatched answer', async () => {
    const first = harness()
    await first.signInWith(tokenResponse(jwt()))
    expect(sessionStorage.getItem('opendatahub-oidc-session')).toBe('1')
    const context = harness()
    const state = await stateOf(context)
    await context.session
      .completeLogin(new URLSearchParams({ error: 'server_error' }))
      .catch(() => undefined)
    expect(sessionStorage.getItem('opendatahub-oidc-session')).toBe('1')
    expect(context.session.canResume()).toBe(true)
    const next = harness()
    next.network.mockResolvedValueOnce(tokenResponse(jwt()))
    await expect(
      next.session.completeLogin(new URLSearchParams({ code: 'c', state })),
    ).resolves.toBe('/')
  })

  it('forgets the resume marker when its own request is answered with an error', async () => {
    const first = harness()
    await first.signInWith(tokenResponse(jwt()))
    const context = harness()
    const state = await stateOf(context)
    await context.session
      .completeLogin(new URLSearchParams({ state, error: 'server_error' }))
      .catch(() => undefined)
    expect(context.session.canResume()).toBe(false)
  })

  it('reports a silent sign-in that found no Keycloak session', async () => {
    await harness().signInWith(tokenResponse(jwt()))
    const context = harness()
    context.network.mockResolvedValue(new Response(null))
    await context.session.restore('/back')
    const state = new URL(context.navigate.mock.calls[0]![0]).searchParams.get(
      'state',
    )!
    const failure = context.session.completeLogin(
      new URLSearchParams({ state, error: 'login_required' }),
    )
    await expect(failure).rejects.toBeInstanceOf(SignInRequired)
    await expect(failure).rejects.toMatchObject({ next: '/back' })
  })
})

describe('the sign-in window', () => {
  it('hands the answer to the opener, only from the sign-in window', () => {
    const { session } = harness()
    expect(session.answerOpener('?code=c')).toBe(false)
    const post = vi.fn()
    const close = vi.spyOn(window, 'close').mockImplementation(() => {})
    Object.defineProperty(window, 'opener', {
      value: { postMessage: post },
      configurable: true,
    })
    window.name = 'opendatahub-oidc-popup'
    expect(session.answerOpener('?code=c&state=s')).toBe(true)
    expect(post).toHaveBeenCalledWith(
      { type: 'opendatahub-oidc-answer', query: '?code=c&state=s' },
      origin,
    )
    expect(close).toHaveBeenCalled()
    window.name = ''
    Object.defineProperty(window, 'opener', { value: null, configurable: true })
  })
})

describe('answers this tab already dealt with', () => {
  const answered = (entries: unknown) =>
    sessionStorage.setItem('opendatahub-oidc-answered', JSON.stringify(entries))

  it('makes no token request for a used answer, even with a code', async () => {
    const context = harness()
    answered([{ state: 'old', next: '/profile', kind: 'used' }])
    await expect(
      context.session.completeLogin(
        new URLSearchParams({ code: 'c', state: 'old' }),
      ),
    ).rejects.toMatchObject({ name: 'NothingToComplete', next: '/profile' })
    expect(context.network).not.toHaveBeenCalled()
    expect(context.session.signedIn.get()).toBe(false)
  })

  it('sanitises a recorded next that was tampered with', async () => {
    const context = harness()
    answered([
      { state: 'a', next: 'https://evil.example/x', kind: 'used' },
      { state: 'b', next: '/.//evil.example', kind: 'used' },
    ])
    for (const state of ['a', 'b']) {
      await expect(
        context.session.completeLogin(new URLSearchParams({ state })),
      ).rejects.toMatchObject({ name: 'NothingToComplete', next: '/' })
    }
  })

  it('ignores entries that are not of the recorded shape', async () => {
    const context = harness()
    answered([
      null,
      5,
      'x',
      { state: 'odd' },
      { state: 'odd', next: '/', kind: 'other' },
    ])
    await expect(
      context.session.completeLogin(
        new URLSearchParams({ code: 'c', state: 'odd' }),
      ),
    ).rejects.toMatchObject({ code: 'answer-mismatch' })
    sessionStorage.setItem('opendatahub-oidc-answered', '{not json')
    await expect(
      context.session.completeLogin(
        new URLSearchParams({ code: 'c', state: 'odd' }),
      ),
    ).rejects.toMatchObject({ code: 'answer-mismatch' })
  })

  it('starts a new sign-in when a code arrives for a request that was abandoned', async () => {
    const context = harness()
    await context.session.signIn('/profile')
    const state = new URL(context.navigate.mock.calls[0]![0]).searchParams.get(
      'state',
    )!
    expect(await context.session.resume('/profile')).toBe(false)
    context.network.mockClear()
    await expect(
      context.session.completeLogin(new URLSearchParams({ code: 'c', state })),
    ).rejects.toMatchObject({ name: 'SignInRequired', next: '/profile' })
    expect(context.network).not.toHaveBeenCalled()
  })

  it('is declined after a used answer is visited, until a sign-in is asked for', async () => {
    const context = harness()
    answered([{ state: 'old', next: '/', kind: 'used' }])
    await expect(
      context.session.completeLogin(new URLSearchParams({ state: 'old' })),
    ).rejects.toBeInstanceOf(Error)
    expect(await context.session.resume('/')).toBe(false)
    expect(context.navigate).not.toHaveBeenCalled()
    await context.session.signIn('/')
    context.network.mockResolvedValue(new Response(null))
    sessionStorage.removeItem('opendatahub-oidc-flow')
    expect(await context.session.resume('/')).toBe(true)
  })
})
