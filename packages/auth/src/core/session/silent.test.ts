import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { harness, jwt, tokenResponse } from '../../../test/support.ts'
import { signInWindow } from './constants.ts'

// A frame in a detached element never loads, so the tests see it without a network.
const holder = document.createElement('div')
const ssoTimeout = 4_000
const frameWindow = {} as Window

beforeEach(() => {
  vi.spyOn(document.body, 'append').mockImplementation((...nodes) =>
    holder.append(...nodes),
  )
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(
    frameWindow,
  )
})

afterEach(() => {
  sessionStorage.clear()
  holder.replaceChildren()
  window.history.replaceState(null, '', '/')
  window.name = ''
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const silentUrl = () => `${window.location.origin}/silent-check-sso.html`
const frame = () => holder.querySelector('iframe')
const quiet = { announce: false }
const loud = { announce: true }

function answer(
  query: string,
  {
    origin = window.location.origin,
    source = frameWindow as Window | null,
  } = {},
) {
  window.dispatchEvent(
    new MessageEvent('message', {
      origin,
      source,
      data: `${silentUrl()}${query}`,
    }),
  )
}

async function started(options = quiet) {
  const context = harness()
  const done = context.session.checkSso(options)
  await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
  const url = new URL(frame()!.src)
  return { ...context, done, state: url.searchParams.get('state')!, url }
}

describe('the single sign-on check', () => {
  it('asks Keycloak in a hidden frame without leaving the page', async () => {
    const { done, url, navigate } = await started()
    expect(frame()!.hidden).toBe(true)
    expect(url.searchParams.get('prompt')).toBe('none')
    expect(url.searchParams.get('redirect_uri')).toBe(silentUrl())
    answer(`?error=login_required&state=${url.searchParams.get('state')}`)
    await done
    expect(navigate).not.toHaveBeenCalled()
  })

  it('answers at the path the session was given', async () => {
    const context = harness({ silentPath: '/elsewhere.html' })
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    const url = new URL(frame()!.src)
    expect(url.searchParams.get('redirect_uri')).toBe(
      `${window.location.origin}/elsewhere.html`,
    )
    answer(`?error=login_required&state=${url.searchParams.get('state')}`)
    await done
  })

  it('signs in with the code the silent page posts, and removes the frame', async () => {
    const context = await started()
    context.network.mockResolvedValueOnce(
      tokenResponse(jwt({ preferred_username: 'dora' })),
    )
    answer(`?code=c-1&state=${context.state}`)
    await expect(context.done).resolves.toBe('signed-in')
    expect(context.session.user.get()).toBe('dora')
    const form = context.network.mock.calls[0]![1]!.body as URLSearchParams
    expect(form.get('code')).toBe('c-1')
    expect(form.get('redirect_uri')).toBe(silentUrl())
    expect(frame()).toBeNull()
  })

  it.each([
    'login_required',
    'interaction_required',
    'consent_required',
    'account_selection_required',
  ])('is signed out, quietly, when Keycloak answers %s', async (error) => {
    const context = await started(loud)
    answer(`?error=${error}&state=${context.state}`)
    await expect(context.done).resolves.toBe('signed-out')
    expect(context.session.signedIn.get()).toBe(false)
    expect(context.session.notice.get()).toBeNull()
    expect(frame()).toBeNull()
  })

  it('has no notice for an error that is not "no session": Keycloak did answer', async () => {
    const context = await started(loud)
    answer(`?error=access_denied&state=${context.state}`)
    await expect(context.done).resolves.toBe('refused')
    expect(context.network).not.toHaveBeenCalled()
    expect(context.session.notice.get()).toBeNull()
  })

  it('is unreachable when nothing answers in time, and says so only when asked to', async () => {
    vi.useFakeTimers()
    for (const [options, notice] of [
      [loud, { code: 'unreachable' }],
      [quiet, null],
    ] as const) {
      const context = harness()
      const done = context.session.checkSso(options)
      await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
      await vi.advanceTimersByTimeAsync(ssoTimeout)
      await expect(done).resolves.toBe('unreachable')
      expect(context.session.signedIn.get()).toBe(false)
      expect(context.session.notice.get()).toEqual(notice)
      expect(frame()).toBeNull()
    }
  })

  it('is unreachable when the code cannot be exchanged', async () => {
    const context = await started(loud)
    context.network.mockRejectedValueOnce(new TypeError('offline'))
    answer(`?code=c-1&state=${context.state}`)
    await expect(context.done).resolves.toBe('unreachable')
    expect(context.session.notice.get()).toEqual({ code: 'unreachable' })
  })

  it('gives up on a code that is not exchanged within the timeout', async () => {
    vi.useFakeTimers()
    const context = harness()
    context.network.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        }),
    )
    const done = context.session.checkSso(loud)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    answer(`?code=c-1&state=${new URL(frame()!.src).searchParams.get('state')}`)
    await vi.advanceTimersByTimeAsync(ssoTimeout)
    await expect(done).resolves.toBe('unreachable')
    expect(context.session.signedIn.get()).toBe(false)
  })

  it('clears the notice once a session is adopted', async () => {
    vi.useFakeTimers()
    const context = harness()
    const first = context.session.checkSso(loud)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    await vi.advanceTimersByTimeAsync(ssoTimeout)
    await first
    expect(context.session.notice.get()).not.toBeNull()
    vi.useRealTimers()
    await context.signInWith(tokenResponse(jwt()))
    expect(context.session.notice.get()).toBeNull()
  })

  it('ignores a message from another origin, another window or another state', async () => {
    vi.useFakeTimers()
    const context = harness()
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    const state = new URL(frame()!.src).searchParams.get('state')
    answer(`?code=c&state=${state}`, { origin: 'https://evil.example' })
    answer(`?code=c&state=${state}`, { source: {} as Window })
    answer(`?code=c&state=${state}`, { source: null })
    answer('?code=c&state=another')
    await vi.advanceTimersByTimeAsync(ssoTimeout)
    await done
    expect(context.network).not.toHaveBeenCalled()
    expect(context.session.signedIn.get()).toBe(false)
  })

  it('leaves a sign-in the person has under way in this tab as it is', async () => {
    const context = harness()
    await context.session.signIn('/here')
    const flow = sessionStorage.getItem('opendatahub-oidc-flow')
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    answer(
      `?error=login_required&state=${new URL(frame()!.src).searchParams.get('state')}`,
    )
    await done
    expect(sessionStorage.getItem('opendatahub-oidc-flow')).toBe(flow)
  })

  it('adopts nothing when the session ended while the code was being exchanged', async () => {
    const context = await started()
    let release!: (response: Response) => void
    context.network.mockReturnValueOnce(
      new Promise<Response>((resolve) => (release = resolve)),
    )
    answer(`?code=c-1&state=${context.state}`)
    await vi.waitFor(() => expect(context.network).toHaveBeenCalled())
    context.session.signOut()
    release(tokenResponse(jwt()))
    await expect(context.done).resolves.toBe('skipped')
    expect(context.session.signedIn.get()).toBe(false)
  })
})

describe('the single sign-on check is skipped', () => {
  async function skipped(context: ReturnType<typeof harness>) {
    await expect(context.session.checkSso(quiet)).resolves.toBe('skipped')
    expect(frame()).toBeNull()
  }

  it('when a session is held', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    await skipped(context)
  })

  it('on the callback page whose address answers the sign-in stored in this tab', async () => {
    const context = harness()
    await context.session.signIn('/here')
    const state = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    ).state
    window.history.replaceState(
      null,
      '',
      `/auth/callback?code=c&state=${state}`,
    )
    await skipped(context)
    window.history.replaceState(
      null,
      '',
      `/auth/callback?error=access_denied&state=${state}`,
    )
    await skipped(context)
  })

  it('in the sign-in window, which only hands its answer to the page that opened it', async () => {
    window.name = signInWindow
    window.history.replaceState(null, '', '/auth/callback?code=c&state=s')
    Object.defineProperty(window, 'opener', {
      value: {},
      configurable: true,
    })
    await skipped(harness())
    Object.defineProperty(window, 'opener', { value: null, configurable: true })
  })

  it('inside a frame', async () => {
    vi.spyOn(window, 'top', 'get').mockReturnValue({} as Window)
    await skipped(harness())
  })
})

describe('the single sign-on check on a callback page that completes nothing', () => {
  const visit = (state: string) =>
    window.history.replaceState(
      null,
      '',
      `/auth/callback?code=c&state=${state}`,
    )

  it('asks Keycloak, so a session is found when Back left a used answer', async () => {
    visit('used')
    const { done, state } = await started()
    answer(`?error=login_required&state=${state}`)
    await expect(done).resolves.toBe('signed-out')
  })

  it('asks Keycloak although another sign-in of the tab is stored, and drops that one once the used answer is recognised', async () => {
    const earlier = harness()
    await earlier.session.signIn('/profile')
    const first = JSON.parse(
      sessionStorage.getItem('opendatahub-oidc-flow')!,
    ).state
    earlier.network.mockResolvedValueOnce(tokenResponse(jwt()))
    await earlier.session.completeLogin(
      new URLSearchParams({ code: 'c', state: first }),
    )
    await earlier.session.signIn('/other')
    expect(sessionStorage.getItem('opendatahub-oidc-flow')).not.toBeNull()

    visit(first)
    const context = harness()
    expect(context.session.signInPending()).toBe(false)
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    answer(
      `?error=login_required&state=${new URL(frame()!.src).searchParams.get('state')}`,
    )
    await expect(done).resolves.toBe('signed-out')
    await expect(
      context.session.completeLogin(
        new URLSearchParams({ code: 'c', state: first }),
      ),
    ).rejects.toMatchObject({ name: 'NothingToComplete', next: '/profile' })
    expect(sessionStorage.getItem('opendatahub-oidc-flow')).toBeNull()
  })
})

describe('a sign-out that did not reach Keycloak', () => {
  async function signedOutWithoutKeycloak() {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    context.session.signOut()
    context.navigate.mockClear()
    return context
  }

  it('is finished by the next load instead of signing the person in again', async () => {
    const context = await signedOutWithoutKeycloak()
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c-2&state=${new URL(frame()!.src).searchParams.get('state')}`)
    await expect(done).resolves.toBe('leaving')
    expect(context.session.signedIn.get()).toBe(false)
    const target = new URL(context.navigate.mock.calls.at(-1)![0])
    expect(target.pathname).toBe(
      '/auth/realms/noi/protocol/openid-connect/logout',
    )
    expect(target.searchParams.get('id_token_hint')).toBe('id-token-1')
  })

  it('is over once Keycloak says it holds no session', async () => {
    const context = await signedOutWithoutKeycloak()
    const first = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    answer(
      `?error=login_required&state=${new URL(frame()!.src).searchParams.get('state')}`,
    )
    await expect(first).resolves.toBe('signed-out')
    holder.replaceChildren()

    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c-3&state=${new URL(frame()!.src).searchParams.get('state')}`)
    await expect(done).resolves.toBe('signed-in')
  })

  it('is over when the person asks to sign in again', async () => {
    const context = await signedOutWithoutKeycloak()
    await context.session.signIn('/')
    const done = context.session.checkSso(quiet)
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    context.network.mockResolvedValueOnce(tokenResponse(jwt()))
    answer(`?code=c-4&state=${new URL(frame()!.src).searchParams.get('state')}`)
    await expect(done).resolves.toBe('signed-in')
  })
})
