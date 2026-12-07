import { describe, expect, it, vi } from 'vitest'
import createClient from 'openapi-fetch'
import { createAuthFetch } from './auth-fetch.ts'
import { scopeOf } from './scope.ts'
import { apiUrl } from '../../../test/support.ts'

interface Calls {
  url: string
  authorization: string | null
  body: string
}

function setup(options: { token?: string; renewable?: boolean } = {}) {
  let token = options.token ?? 'token-1'
  let epoch = 0
  const calls: Calls[] = []
  const answers: number[] = []
  const send = vi.fn(
    async (input: Request | string | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      calls.push({
        url: request.url,
        authorization: request.headers.get('Authorization'),
        body: await request.text(),
      })
      return new Response(null, { status: answers.shift() ?? 200 })
    },
  )
  const unauthorized = vi.fn(async (sent: string) => {
    if (!options.renewable) return false
    token = `${sent}-renewed`
    return true
  })
  let settled: Promise<void> = Promise.resolve()
  const authFetch = createAuthFetch({
    fetch: send as typeof fetch,
    accessToken: () => token,
    epoch: () => epoch,
    unauthorized,
    settled: () => settled,
    scopes: [scopeOf(apiUrl)],
  })
  return {
    authFetch,
    calls,
    answers,
    unauthorized,
    setToken: (t: string) => (token = t),
    hold: (until: Promise<void>) => (settled = until),
    endSession: () => epoch++,
  }
}

describe('the authenticated fetch', () => {
  it('holds a request for an API until the session is known, then sends it with the token that came', async () => {
    const { authFetch, calls, hold, setToken } = setup()
    setToken('')
    let known!: () => void
    hold(new Promise<void>((resolve) => (known = resolve)))
    const sent = authFetch(`${apiUrl}/v1/collections`)
    await Promise.resolve()
    expect(calls).toHaveLength(0)
    setToken('token-2')
    known()
    await sent
    expect(calls[0]!.authorization).toBe('Bearer token-2')
  })

  it('does not hold a request for any other origin', async () => {
    const { authFetch, calls, hold } = setup()
    hold(new Promise<void>(() => {}))
    await authFetch('https://third-party.example/v1/collections')
    expect(calls).toHaveLength(1)
  })

  it('adds the bearer for an API origin', async () => {
    const { authFetch, calls } = setup()
    await authFetch(`${apiUrl}/v1/collections`)
    expect(calls[0]!.authorization).toBe('Bearer token-1')
  })

  it('never sends the bearer to another origin', async () => {
    const { authFetch, calls } = setup()
    await authFetch('https://third-party.example/v1/collections')
    expect(calls[0]!.authorization).toBeNull()
  })

  it('goes out anonymously without a session', async () => {
    const { authFetch, calls, answers, unauthorized } = setup({ token: '' })
    answers.push(401)
    const response = await authFetch(`${apiUrl}/v1/collections`)
    expect(calls[0]!.authorization).toBeNull()
    expect(response.status).toBe(401)
    expect(unauthorized).not.toHaveBeenCalled()
  })

  it('sends a request refused with 401 again with the renewed token, body intact', async () => {
    const { authFetch, calls, answers } = setup({ renewable: true })
    answers.push(401, 200)
    const response = await authFetch(`${apiUrl}/v1/collections`, {
      method: 'POST',
      body: JSON.stringify({ title: 'Parking' }),
      headers: { 'Content-Type': 'application/json' },
    })
    expect(response.status).toBe(200)
    expect(calls.map((call) => call.authorization)).toEqual([
      'Bearer token-1',
      'Bearer token-1-renewed',
    ])
    expect(calls.map((call) => call.body)).toEqual([
      '{"title":"Parking"}',
      '{"title":"Parking"}',
    ])
  })

  it('sends again only once', async () => {
    const { authFetch, calls, answers, unauthorized } = setup({
      renewable: true,
    })
    answers.push(401, 401)
    const response = await authFetch(`${apiUrl}/v1/collections`)
    expect(response.status).toBe(401)
    expect(calls).toHaveLength(2)
    expect(unauthorized).toHaveBeenCalledOnce()
  })

  it('returns the 401 when the session cannot renew', async () => {
    const { authFetch, calls, answers } = setup({ renewable: false })
    answers.push(401)
    expect((await authFetch(`${apiUrl}/v1/collections`)).status).toBe(401)
    expect(calls).toHaveLength(1)
  })

  it('tells the session which epoch the request left in', async () => {
    const { authFetch, answers, unauthorized } = setup({ renewable: true })
    answers.push(401, 200)
    await authFetch(`${apiUrl}/v1/collections`)
    expect(unauthorized).toHaveBeenCalledWith('token-1', 0)
  })

  it('leaves other statuses alone', async () => {
    const { authFetch, answers, unauthorized } = setup({ renewable: true })
    answers.push(403)
    expect((await authFetch(`${apiUrl}/v1/collections`)).status).toBe(403)
    expect(unauthorized).not.toHaveBeenCalled()
  })

  it('serves openapi-fetch, which sends a Request', async () => {
    const { authFetch, calls, answers } = setup({ renewable: true })
    answers.push(401, 200)
    const client = createClient<{
      '/v1/collections': {
        put: {
          requestBody: { content: { 'application/json': { a: number } } }
          responses: { 200: { content?: never } }
        }
      }
    }>({ baseUrl: apiUrl, fetch: authFetch })
    const { response } = await client.PUT('/v1/collections', { body: { a: 1 } })
    expect(response.status).toBe(200)
    expect(calls.map((call) => call.body)).toEqual(['{"a":1}', '{"a":1}'])
  })
})
