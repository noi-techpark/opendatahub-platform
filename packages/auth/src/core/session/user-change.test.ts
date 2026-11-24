import { afterEach, describe, expect, it, vi } from 'vitest'
import { harness, jwt, tokenResponse } from '../../../test/support.ts'

afterEach(() => {
  sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('another user signing in over an open page', () => {
  async function signedInAs(subject: string) {
    const context = harness()
    await context.signInWith(
      tokenResponse(jwt({ sub: subject, preferred_username: subject })),
    )
    return context
  }

  async function popupSignIn(
    context: Awaited<ReturnType<typeof signedInAs>>,
    answer: Response,
  ) {
    const popup = { location: { href: '' }, closed: false }
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
    const done = context.session.signInInPlace()
    await vi.waitFor(() => expect(popup.location.href).not.toBe(''))
    const state = new URL(popup.location.href).searchParams.get('state')!
    context.network.mockResolvedValue(answer)
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: {
          type: 'opendatahub-oidc-answer',
          query: `?code=c&state=${state}`,
        },
      }),
    )
    return done
  }

  it('tells the end listeners, so the data of the user that left is dropped', async () => {
    const context = await signedInAs('u1')
    const ended = vi.fn()
    context.session.onEnd(ended)
    const welcomed = await popupSignIn(
      context,
      tokenResponse(jwt({ sub: 'u2', preferred_username: 'u2' })),
    )
    expect(welcomed).toBe(true)
    expect(ended).toHaveBeenCalledOnce()
    expect(context.session.subject.get()).toBe('u2')
  })

  it('stays quiet when the same user signs in again', async () => {
    const context = await signedInAs('u1')
    const ended = vi.fn()
    context.session.onEnd(ended)
    await popupSignIn(context, tokenResponse(jwt({ sub: 'u1' })))
    expect(ended).not.toHaveBeenCalled()
  })

  it('lets the end listeners run before the new user is visible', async () => {
    const context = await signedInAs('u1')
    const seen: string[] = []
    context.session.onEnd(() => seen.push(context.session.subject.get()))
    await popupSignIn(
      context,
      tokenResponse(jwt({ sub: 'u2', preferred_username: 'u2' })),
    )
    expect(seen).toEqual(['u1'])
  })
})
