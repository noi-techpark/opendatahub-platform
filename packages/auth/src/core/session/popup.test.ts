import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  harness,
  jwt,
  rejection,
  tokenResponse,
} from '../../../test/support.ts'

afterEach(() => {
  sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const origin = window.location.origin

function popupStub() {
  const popup = { location: { href: '' }, closed: false }
  vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
  return popup
}

async function expired(options: Parameters<typeof harness>[0] = {}) {
  vi.useFakeTimers()
  const context = harness(options)
  await context.signInWith(tokenResponse(jwt(), { expires_in: 60 }))
  context.network.mockResolvedValue(
    Response.json({ error: 'invalid_grant' }, { status: 400 }),
  )
  await vi.advanceTimersByTimeAsync(31_000)
  return context
}

function post(from: string, query: string) {
  window.dispatchEvent(
    new MessageEvent('message', {
      origin: from,
      data: { type: 'opendatahub-oidc-answer', query },
    }),
  )
}

async function opened(popup: ReturnType<typeof popupStub>) {
  await vi.waitFor(() => expect(popup.location.href).not.toBe(''))
  return new URL(popup.location.href).searchParams.get('state')!
}

describe('signing in again in a window of its own', () => {
  it('adopts the answer posted by the window and keeps the page', async () => {
    const { session, network } = await expired()
    const popup = popupStub()
    const done = session.signInInPlace()
    const state = await opened(popup)
    network.mockResolvedValue(
      tokenResponse(jwt({ preferred_username: 'welcome-back' })),
    )
    post(origin, `?code=c&state=${state}`)
    expect(await done).toBe(true)
    expect(session.signInNeeded.get()).toBe(false)
    expect(session.user.get()).toBe('welcome-back')
    expect(session.recovered.get()).toBe(1)
  })

  it('adds the authorize parameters to the window it opens', async () => {
    const { session } = await expired({
      authorizeParams: () => ({ ui_locales: 'it' }),
    })
    const popup = popupStub()
    const done = session.signInInPlace()
    await opened(popup)
    popup.closed = true
    await vi.advanceTimersByTimeAsync(1_100)
    await done
    expect(new URL(popup.location.href).searchParams.get('ui_locales')).toBe(
      'it',
    )
  })

  it('ignores an answer from another origin and refuses one for another request', async () => {
    const { session, network } = await expired()
    const popup = popupStub()
    network.mockClear()
    const settled = vi.fn()
    const done = session.signInInPlace().then(settled, (error: Error) => error)
    const state = await opened(popup)
    post('https://evil.example', `?code=c&state=${state}`)
    await vi.advanceTimersByTimeAsync(0)
    expect(network).not.toHaveBeenCalled()
    expect(settled).not.toHaveBeenCalled()
    post(origin, '?code=c&state=someone-elses')
    expect(await done).toMatchObject({ code: 'answer-mismatch' })
    expect(session.signInNeeded.get()).toBe(true)
  })

  it('does not show the text of an error answer for another request', async () => {
    const { session } = await expired()
    const popup = popupStub()
    const done = rejection(session.signInInPlace())
    await opened(popup)
    post(origin, '?error=access_denied&error_description=Call+555-0100')
    const error = await done
    expect(error).toMatchObject({ code: 'answer-mismatch' })
    expect(error.message).not.toContain('555-0100')
    expect(error.detail).toBeUndefined()
  })

  it('resolves false when the window is closed unanswered, and says when it is blocked', async () => {
    const { session } = await expired()
    const popup = popupStub()
    const done = session.signInInPlace()
    await opened(popup)
    popup.closed = true
    await vi.advanceTimersByTimeAsync(1_100)
    expect(await done).toBe(false)
    vi.spyOn(window, 'open').mockReturnValue(null)
    await expect(session.signInInPlace()).rejects.toMatchObject({
      code: 'popup-blocked',
    })
  })

  it('still takes an answer that arrives right after the window closed', async () => {
    const { session, network } = await expired()
    const popup = popupStub()
    const done = session.signInInPlace()
    const state = await opened(popup)
    popup.closed = true
    await vi.advanceTimersByTimeAsync(500)
    network.mockResolvedValue(
      tokenResponse(jwt({ preferred_username: 'late' })),
    )
    post(origin, `?code=c&state=${state}`)
    expect(await done).toBe(true)
    expect(session.user.get()).toBe('late')
  })

  it('drops the answer when the session ended while the person signed in', async () => {
    const { session, network } = await expired()
    const popup = popupStub()
    const done = session.signInInPlace()
    const state = await opened(popup)
    network.mockResolvedValue(tokenResponse(jwt()))
    session.signOut()
    post(origin, `?code=c&state=${state}`)
    expect(await done).toBe(false)
    expect(session.signedIn.get()).toBe(false)
  })
})
