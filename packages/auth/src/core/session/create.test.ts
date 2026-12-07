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
    await context.session.fetch('https://catalog.example/v1/collections')
    await context.session.fetch('https://account.example/v1/me')
    await context.session.fetch('https://other.example/v1/collections')
    const bearers = context.network.mock.calls
      .slice(-3)
      .map((call) => (call[0] as Request).headers.get('Authorization'))
    expect(bearers).toEqual([`Bearer ${jwt()}`, `Bearer ${jwt()}`, null])
  })
})

describe('a fetch for one API of the session', () => {
  const bearersOf = async (
    context: ReturnType<typeof harness>,
    addresses: string[],
  ) => {
    const scoped = context.session.fetchFor('https://catalog.example/v1')
    context.network.mockResolvedValue(new Response(null))
    const bearers = []
    for (const address of addresses) {
      await scoped(address)
      const sent = context.network.mock.calls.at(-1)![0] as Request
      bearers.push(sent.headers.get('Authorization'))
    }
    return bearers
  }

  it('sends the bearer under that API path only', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    expect(
      await bearersOf(context, [
        'https://catalog.example/v1/collections',
        'https://catalog.example/v1/',
      ]),
    ).toEqual([`Bearer ${jwt()}`, `Bearer ${jwt()}`])
  })

  it.each([
    [
      'another path of the same origin',
      'https://catalog.example/orchestrator/v1/flows',
    ],
    [
      'a dot segment out of the path',
      'https://catalog.example/v1/../orchestrator/v1/flows',
    ],
    [
      'an encoded dot segment',
      'https://catalog.example/v1/%2e%2e/orchestrator/v1/flows',
    ],
    [
      'an encoded slash',
      'https://catalog.example/v1/..%2forchestrator/v1/flows',
    ],
    ['an encoded backslash', 'https://catalog.example/v1/..%5Corchestrator'],
    ['the prefix without its slash', 'https://catalog.example/v1x/collections'],
    ['the origin alone', 'https://catalog.example/'],
    ['another API of the session', 'https://account.example/v1/me'],
    ['another host', 'https://tiles.example/0/0/0.png'],
  ])('sends no bearer to %s', async (_case, address) => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    expect(await bearersOf(context, [address])).toEqual([null])
  })

  it('makes a redirect of a request with the bearer an error', async () => {
    const context = harness()
    await context.signInWith(tokenResponse(jwt()))
    await bearersOf(context, ['https://catalog.example/v1/collections'])
    const sent = context.network.mock.calls.at(-1)![0] as Request
    expect(sent.redirect).toBe('error')
  })

  it('is refused for an origin the session does not send its bearer to', () => {
    const context = harness()
    expect(() => context.session.fetchFor('https://other.example')).toThrow(
      /not an API of this session/,
    )
    expect(() =>
      context.session.fetchFor('https://catalog.example/v1%2f..'),
    ).toThrow(/encoded separator/)
  })

  it('sends the renewed token once the session renewed it', async () => {
    vi.useFakeTimers()
    try {
      const context = harness()
      await context.signInWith(tokenResponse(jwt(), { expires_in: 60 }))
      const catalog = context.session.fetchFor('https://catalog.example/v1')
      const renewed = jwt({ preferred_username: 'carol-renewed' })
      context.network.mockResolvedValueOnce(tokenResponse(renewed))
      await vi.advanceTimersByTimeAsync(31_000)
      context.network.mockResolvedValue(new Response(null))
      await catalog('https://catalog.example/v1/collections')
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
      const catalog = context.session.fetchFor('https://catalog.example/v1')
      const renewed = jwt({ preferred_username: 'carol-renewed' })
      context.network
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(tokenResponse(renewed))
        .mockResolvedValueOnce(new Response('ok'))
      const response = await catalog('https://catalog.example/v1/collections')
      expect(await response.text()).toBe('ok')
      const retried = context.network.mock.calls.at(-1)![0] as Request
      expect(retried.headers.get('Authorization')).toBe(`Bearer ${renewed}`)
    } finally {
      vi.useRealTimers()
    }
  })

  it('hands the code its 401 after one retry, and never asks the person to sign in for it', async () => {
    vi.useFakeTimers()
    try {
      const context = harness()
      await context.signInWith(tokenResponse(jwt(), { expires_in: 3600 }))
      const catalog = context.session.fetchFor('https://catalog.example/v1')
      for (let round = 0; round < 6; round++) {
        await vi.advanceTimersByTimeAsync(20_000)
        context.network
          .mockResolvedValueOnce(new Response(null, { status: 401 }))
          .mockResolvedValueOnce(
            tokenResponse(jwt({ round }), { expires_in: 3600 }),
          )
          .mockResolvedValueOnce(new Response(null, { status: 401 }))
        const response = await catalog('https://catalog.example/v1/collections')
        expect(response.status).toBe(401)
      }
      expect(context.session.signInNeeded.get()).toBe(false)
      expect(context.session.signedIn.get()).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
