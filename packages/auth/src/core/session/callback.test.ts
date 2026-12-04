import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  harness,
  jwt,
  rejection,
  tokenResponse,
} from '../../../test/support.ts'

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
  it('refuses an answer whose state does not match the request this tab waits for', async () => {
    const { session } = harness()
    storeFlow({ state: 'mine', verifier: 'v', next: '/' })
    await expect(
      session.completeLogin(
        new URLSearchParams({ code: 'c', state: 'theirs' }),
      ),
    ).rejects.toMatchObject({ code: 'answer-mismatch' })
    expect(session.signedIn.get()).toBe(false)
  })

  it('leaves for home, exchanging nothing, when an answer reaches a tab that started no sign-in', async () => {
    // The e-mail verification link of a registration opens Keycloak's answer in a new tab.
    const context = harness()
    const left = await context.session
      .completeLogin(new URLSearchParams({ code: 'c', state: 'elsewhere' }))
      .catch((error: unknown) => error)
    expect(left).toMatchObject({ name: 'NothingToComplete', next: '/' })
    expect(context.session.signedIn.get()).toBe(false)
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
    const state = await stateOf(context, '/collections?q=bus')
    const refused = await rejection(
      context.session.completeLogin(
        new URLSearchParams({ state, error: 'access_denied' }),
      ),
    )
    expect(refused.next).toBe('/collections?q=bus')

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
    storeFlow({ state: 'mine', verifier: 'v', next: '/profile' })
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

  it('leaves the pending request alone on an unmatched answer', async () => {
    const context = harness()
    const state = await stateOf(context)
    await context.session
      .completeLogin(new URLSearchParams({ error: 'server_error' }))
      .catch(() => undefined)
    expect(context.session.signInPending()).toBe(false)
    const next = harness()
    next.network.mockResolvedValueOnce(tokenResponse(jwt()))
    await expect(
      next.session.completeLogin(new URLSearchParams({ code: 'c', state })),
    ).resolves.toBe('/')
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
    answered([{ state: 'old', next: '/profile' }])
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
      { state: 'a', next: 'https://evil.example/x' },
      { state: 'b', next: '/.//evil.example' },
    ])
    for (const state of ['a', 'b']) {
      await expect(
        context.session.completeLogin(new URLSearchParams({ state })),
      ).rejects.toMatchObject({ name: 'NothingToComplete', next: '/' })
    }
  })

  it('ignores entries that are not of the recorded shape', async () => {
    const context = harness()
    storeFlow({ state: 'mine', verifier: 'v', next: '/' })
    answered([null, 5, 'x', { state: 'odd' }, { next: '/' }])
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
})

describe('a sign-in pending on the callback page', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    window.name = ''
    Object.defineProperty(window, 'opener', { value: null, configurable: true })
  })

  async function stored() {
    const context = harness()
    await context.session.signIn('/')
    const { state } = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    )
    return { context, state: state as string }
  }

  const visit = (query: string) =>
    window.history.replaceState(null, '', `/auth/callback?${query}`)

  it('is a sign-in sent to Keycloak whose answer, a code or an error, is in the address of the callback page', async () => {
    const { context, state } = await stored()
    expect(context.session.signInPending()).toBe(false)
    visit(`code=c&state=${state}`)
    expect(context.session.signInPending()).toBe(true)
    visit(`error=access_denied&state=${state}`)
    expect(context.session.signInPending()).toBe(true)
  })

  it('is not one when the address answers another request, carries no answer or is not the callback page', async () => {
    const { context, state } = await stored()
    visit(`code=c&state=${state}x`)
    expect(context.session.signInPending()).toBe(false)
    visit(`state=${state}`)
    expect(context.session.signInPending()).toBe(false)
    window.history.replaceState(null, '', `/?code=c&state=${state}`)
    expect(context.session.signInPending()).toBe(false)
  })

  it('is the sign-in window, whose answer goes to the page that opened it', () => {
    const { session } = harness()
    window.name = 'opendatahub-oidc-popup'
    Object.defineProperty(window, 'opener', { value: {}, configurable: true })
    expect(session.signInPending()).toBe(false)
    visit('code=c&state=s')
    expect(session.signInPending()).toBe(true)
  })
})
