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
