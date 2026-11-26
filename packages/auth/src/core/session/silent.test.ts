import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { harness, jwt, tokenResponse } from '../../../test/support.ts'
import { storeFlow } from './storage.ts'

// A frame in a detached element never loads, so the tests see it without a network.
const holder = document.createElement('div')

beforeEach(() => {
  vi.spyOn(document.body, 'append').mockImplementation((...nodes) =>
    holder.append(...nodes),
  )
})

afterEach(() => {
  sessionStorage.clear()
  holder.replaceChildren()
  window.history.replaceState(null, '', '/')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const silentUrl = () => `${window.location.origin}/silent-check-sso.html`
const frame = () => holder.querySelector('iframe')

function answer(query: string, origin = window.location.origin) {
  window.dispatchEvent(
    new MessageEvent('message', { origin, data: `${silentUrl()}${query}` }),
  )
}

async function started() {
  const context = harness()
  const done = context.session.checkSso()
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

  it('signs in with the code the silent page posts, and removes the frame', async () => {
    const context = await started()
    context.network.mockResolvedValueOnce(
      tokenResponse(jwt({ preferred_username: 'dora' })),
    )
    answer(`?code=c-1&state=${context.state}`)
    await context.done
    expect(context.session.user.get()).toBe('dora')
    const form = context.network.mock.calls[0]![1]!.body as URLSearchParams
    expect(form.get('code')).toBe('c-1')
    expect(form.get('redirect_uri')).toBe(silentUrl())
    expect(frame()).toBeNull()
    expect(context.session.signInPending()).toBe(false)
  })

  it('stays signed out, quietly, when Keycloak has no session', async () => {
    const context = await started()
    answer(`?error=login_required&state=${context.state}`)
    await context.done
    expect(context.session.signedIn.get()).toBe(false)
    expect(context.session.notice.get()).toBeNull()
    expect(frame()).toBeNull()
  })

  it('stays signed out when nothing answers in time', async () => {
    vi.useFakeTimers()
    const context = harness()
    const done = context.session.checkSso()
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    await vi.advanceTimersByTimeAsync(4_000)
    await done
    expect(context.session.signedIn.get()).toBe(false)
    expect(context.session.signInPending()).toBe(false)
    expect(frame()).toBeNull()
  })

  it('ignores messages from another origin or with another state', async () => {
    vi.useFakeTimers()
    const context = harness()
    const done = context.session.checkSso()
    await vi.waitFor(() => expect(frame()).not.toBeNull(), { interval: 1 })
    const state = new URL(frame()!.src).searchParams.get('state')
    answer(`?code=c&state=${state}`, 'https://evil.example')
    answer('?code=c&state=another')
    await vi.advanceTimersByTimeAsync(4_000)
    await done
    expect(context.network).not.toHaveBeenCalled()
    expect(context.session.signedIn.get()).toBe(false)
  })
})

describe('the single sign-on check is skipped', () => {
  async function skipped(context: ReturnType<typeof harness>) {
    await context.session.checkSso()
    expect(frame()).toBeNull()
  }

  it('when a session is held', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    await skipped(context)
  })

  it('after sign-out, and after a sign-in the person left unanswered', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    context.session.signOut()
    await skipped(context)
    sessionStorage.clear()
    await harness().session.signIn('/here')
    await skipped(harness())
  })

  it('not by a check of its own that a reload cut short', async () => {
    storeFlow({
      state: 'old',
      verifier: 'v',
      next: '/',
      silent: true,
      redirectUri: silentUrl(),
    })
    const { done, state } = await started()
    answer(`?error=login_required&state=${state}`)
    await done
  })

  it('on the callback page', async () => {
    window.history.replaceState(null, '', '/auth/callback?code=c&state=s')
    await skipped(harness())
  })

  it('inside a frame', async () => {
    vi.spyOn(window, 'top', 'get').mockReturnValue({} as Window)
    await skipped(harness())
  })
})
