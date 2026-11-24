import { afterEach, describe, expect, it, vi } from 'vitest'
import { harness, jwt, tokenResponse } from '../../../test/support.ts'
import { renewBackoff } from './renewal.ts'

afterEach(() => {
  sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('renewing', () => {
  it('renews the access token before it expires and schedules the next', async () => {
    vi.useFakeTimers()
    const { session, network, signInWith } = harness()
    await signInWith(tokenResponse(jwt(), { expires_in: 60 }))
    const renewed = jwt({ preferred_username: 'carol-renewed' })
    network.mockResolvedValueOnce(tokenResponse(renewed, { expires_in: 60 }))
    await vi.advanceTimersByTimeAsync(31_000)
    expect(network).toHaveBeenCalledTimes(2)
    const form = new URLSearchParams(String(network.mock.calls[1]![1]!.body))
    expect(form.get('grant_type')).toBe('refresh_token')
    expect(form.get('refresh_token')).toBe('refresh-1')
    expect(session.accessToken.get()).toBe(renewed)
    expect(session.user.get()).toBe('carol-renewed')
  })

  it('keeps the session and retries with backoff when a renewal fails in transit', async () => {
    vi.useFakeTimers()
    const { session, network, signInWith } = harness()
    await signInWith(tokenResponse(jwt(), { expires_in: 60 }))
    const renewed = jwt({ preferred_username: 'back' })
    network
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValue(tokenResponse(renewed))
    await vi.advanceTimersByTimeAsync(31_000)
    expect(network).toHaveBeenCalledTimes(2)
    expect(session.signedIn.get()).toBe(true)
    await vi.advanceTimersByTimeAsync(renewBackoff[0]! + 100)
    expect(network).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(renewBackoff[1]! + 100)
    expect(network).toHaveBeenCalledTimes(4)
    expect(session.user.get()).toBe('back')
    expect(session.signInNeeded.get()).toBe(false)
  })

  it('keeps the page and asks for a sign-in in place when the refresh token is refused', async () => {
    vi.useFakeTimers()
    const { session, network, navigate, signInWith } = harness()
    await signInWith(tokenResponse(jwt(), { expires_in: 60 }))
    network.mockResolvedValue(
      Response.json({ error: 'invalid_grant' }, { status: 400 }),
    )
    await vi.advanceTimersByTimeAsync(31_000)
    expect(session.signInNeeded.get()).toBe(true)
    expect(session.signedIn.get()).toBe(true)
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('asks for a sign-in when the session has no refresh token to renew with', async () => {
    const { session, signInWith } = harness()
    await signInWith(tokenResponse(jwt(), { refresh_token: '' }))
    vi.useFakeTimers()
    vi.setSystemTime(Date.now() + 60_000)
    expect(await session.unauthorized(session.accessToken.get())).toBe(false)
    expect(session.signInNeeded.get()).toBe(true)
  })
})

describe('a renewal racing the end of the session', () => {
  async function renewing() {
    vi.useFakeTimers()
    const context = harness()
    await context.signInWith(tokenResponse(jwt(), { expires_in: 60 }))
    let answer: (response: Response) => void = () => {}
    context.network.mockReturnValueOnce(
      new Promise<Response>((resolve) => (answer = resolve)),
    )
    await vi.advanceTimersByTimeAsync(31_000)
    return { ...context, answer: (response: Response) => answer(response) }
  }

  it('does not bring a signed-out session back', async () => {
    const { session, answer } = await renewing()
    session.signOut()
    answer(tokenResponse(jwt({ n: 2 })))
    await vi.advanceTimersByTimeAsync(0)
    expect(session.signedIn.get()).toBe(false)
    expect(session.accessToken.get()).toBe('')
    expect(session.canResume()).toBe(false)
  })

  it('does not renew again once the session ended', async () => {
    const { session, network, answer } = await renewing()
    session.signOut()
    answer(tokenResponse(jwt({ n: 2 }), { expires_in: 60 }))
    await vi.advanceTimersByTimeAsync(120_000)
    expect(network).toHaveBeenCalledTimes(2)
  })

  it('does not ask for a sign-in when the refusal arrives after the session ended', async () => {
    const { session, answer } = await renewing()
    session.signOut()
    answer(Response.json({ error: 'invalid_grant' }, { status: 400 }))
    await vi.advanceTimersByTimeAsync(0)
    expect(session.signInNeeded.get()).toBe(false)
  })
})

describe('a request of a user that has left, refused with 401', () => {
  it('is not sent again with the bearer of the user who signed in since', async () => {
    const a = jwt({ sub: 'a', n: 1 })
    const b = jwt({ sub: 'b', n: 2 })
    const context = harness()
    const { session, network } = context
    await context.signInWith(tokenResponse(a))
    let apiCalls = 0
    network.mockImplementation(async (input) => {
      const url = input instanceof Request ? input.url : String(input)
      if (url.endsWith('/token')) return tokenResponse(b)
      apiCalls++
      if (apiCalls === 1) {
        await session.signIn('/')
        const flow = JSON.parse(
          sessionStorage.getItem('opendatahub-oidc-flow')!,
        )
        await session.completeLogin(
          new URLSearchParams({ code: 'c', state: flow.state }),
        )
        return new Response(null, { status: 401 })
      }
      return new Response(null, { status: 200 })
    })
    const response = await session.fetch('https://catalog.example/v1/datasets')
    expect(session.subject.get()).toBe('b')
    expect(response.status).toBe(401)
    expect(apiCalls).toBe(1)
  })
})

describe('a request refused with 401', () => {
  it('renews at once, once, and not for a token already replaced', async () => {
    vi.useFakeTimers()
    const first = jwt({ n: 1 })
    const second = jwt({ n: 2 })
    const { session, network, signInWith } = harness()
    await signInWith(tokenResponse(first))
    expect(await session.unauthorized(first)).toBe(false)
    vi.setSystemTime(Date.now() + 20_000)
    network.mockResolvedValue(tokenResponse(second))
    const answers = await Promise.all([
      session.unauthorized(first),
      session.unauthorized(first),
    ])
    expect(answers).toEqual([true, true])
    expect(network).toHaveBeenCalledTimes(2)
    expect(session.accessToken.get()).toBe(second)
    expect(session.recovered.get()).toBe(1)
    expect(await session.unauthorized(first)).toBe(true)
    expect(await session.unauthorized(second)).toBe(false)
    expect(network).toHaveBeenCalledTimes(2)
  })

  it('counts a 401 that joins a scheduled renewal already running', async () => {
    vi.useFakeTimers()
    const first = jwt({ n: 1 })
    const { session, network, signInWith } = harness()
    await signInWith(tokenResponse(first, { expires_in: 60 }))
    let answer: (response: Response) => void = () => {}
    network.mockReturnValueOnce(
      new Promise<Response>((resolve) => (answer = resolve)),
    )
    await vi.advanceTimersByTimeAsync(31_000)
    const refused = session.unauthorized(first)
    answer(tokenResponse(jwt({ n: 2 })))
    expect(await refused).toBe(true)
    expect(network).toHaveBeenCalledTimes(2)
    expect(session.recovered.get()).toBe(1)
  })

  it('asks the person after a server keeps refusing renewed tokens', async () => {
    vi.useFakeTimers()
    const { session, network, signInWith } = harness()
    await signInWith(tokenResponse(jwt({ n: 0 })))
    let outcome = true
    for (let attempt = 1; attempt <= 4 && outcome; attempt++) {
      vi.setSystemTime(Date.now() + 15_000 * 2 ** attempt)
      network.mockResolvedValue(tokenResponse(jwt({ n: attempt })))
      outcome = await session.unauthorized(session.accessToken.get())
    }
    expect(outcome).toBe(false)
    expect(session.signInNeeded.get()).toBe(true)
  })

  it('has nothing to renew without a session', async () => {
    const { session } = harness()
    expect(await session.unauthorized('x')).toBe(false)
  })
})
