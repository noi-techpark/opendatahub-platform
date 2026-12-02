import { afterEach, describe, expect, it, vi } from 'vitest'
import { harness, jwt, tokenResponse } from '../../../test/support.ts'

afterEach(() => {
  sessionStorage.clear()
  vi.restoreAllMocks()
})

describe('the bearer origins of a session', () => {
  it('match however the origin was written in the configuration', async () => {
    const context = harness({
      apiOrigins: [
        'https://CATALOG.example:443/',
        'https://account.example/v1',
      ],
    })
    await context.signInWith(tokenResponse(jwt()))
    context.network.mockResolvedValue(new Response(null))
    await context.session.fetch('https://catalog.example/v1/datasets')
    await context.session.fetch('https://account.example/v1/me')
    await context.session.fetch('https://other.example/v1/datasets')
    const bearers = context.network.mock.calls
      .slice(-3)
      .map((call) => (call[0] as Request).headers.get('Authorization'))
    expect(bearers).toEqual([`Bearer ${jwt()}`, `Bearer ${jwt()}`, null])
  })
})

describe('a fetch for one API of the session', () => {
  it('sends the bearer to that API only', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    context.network.mockResolvedValue(new Response(null))
    const catalog = context.session.fetchFor('https://catalog.example/v1')
    await catalog('https://catalog.example/v1/datasets')
    await catalog('https://account.example/v1/me')
    await catalog('https://tiles.example/0/0/0.png')
    const bearers = context.network.mock.calls
      .slice(-3)
      .map((call) => (call[0] as Request).headers.get('Authorization'))
    expect(bearers).toEqual([`Bearer ${jwt()}`, null, null])
  })

  it('is refused for an origin the session does not send its bearer to', () => {
    const context = harness()
    expect(() => context.session.fetchFor('https://other.example')).toThrow(
      /not an API of this session/,
    )
  })

  it('sends the renewed token once the session renewed it', async () => {
    vi.useFakeTimers()
    try {
      const context = harness()
      await context.signInWith(tokenResponse(jwt(), { expires_in: 60 }))
      const catalog = context.session.fetchFor('https://catalog.example')
      const renewed = jwt({ preferred_username: 'carol-renewed' })
      context.network.mockResolvedValueOnce(tokenResponse(renewed))
      await vi.advanceTimersByTimeAsync(31_000)
      context.network.mockResolvedValue(new Response(null))
      await catalog('https://catalog.example/v1/datasets')
      const sent = context.network.mock.calls.at(-1)![0] as Request
      expect(sent.headers.get('Authorization')).toBe(`Bearer ${renewed}`)
    } finally {
      vi.useRealTimers()
    }
  })

  it('renews the token and sends the request again when the API answers 401', async () => {
    vi.useFakeTimers()
    try {
      const context = harness()
      await context.signInWith(tokenResponse(jwt()))
      // A 401 right after a sign-in is the server's answer, not an expired token.
      await vi.advanceTimersByTimeAsync(20_000)
      const catalog = context.session.fetchFor('https://catalog.example')
      const renewed = jwt({ preferred_username: 'carol-renewed' })
      context.network
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(tokenResponse(renewed))
        .mockResolvedValueOnce(new Response('ok'))
      const response = await catalog('https://catalog.example/v1/datasets')
      expect(await response.text()).toBe('ok')
      const retried = context.network.mock.calls.at(-1)![0] as Request
      expect(retried.headers.get('Authorization')).toBe(`Bearer ${renewed}`)
    } finally {
      vi.useRealTimers()
    }
  })
})
