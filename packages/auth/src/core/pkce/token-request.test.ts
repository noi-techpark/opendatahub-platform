import { describe, expect, it, vi } from 'vitest'
import { jwt } from '../../../test/support.ts'
import { exchangeCode, refreshTokens, TokenError } from './token-request.ts'

const config = { issuer: 'https://sso.example/realms/noi', clientId: 'app' }

function bodyOf(
  fetcher: { mock: { calls: unknown[][] } },
  call = 0,
): URLSearchParams {
  return new URLSearchParams(
    String((fetcher.mock.calls[call]![1] as RequestInit).body),
  )
}

describe('token requests', () => {
  it('exchanges a code and refreshes with form posts', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        access_token: jwt(),
        refresh_token: 'r',
        expires_in: 300,
      }),
    )
    const tokens = await exchangeCode(
      config,
      { code: 'c', verifier: 'v', redirectUri: 'https://app/cb' },
      fetcher,
    )
    expect(tokens).toMatchObject({ accessToken: jwt(), refreshToken: 'r' })
    expect(fetcher.mock.calls[0]![0]).toBe(
      'https://sso.example/realms/noi/protocol/openid-connect/token',
    )
    expect(Object.fromEntries(bodyOf(fetcher))).toEqual({
      client_id: 'app',
      grant_type: 'authorization_code',
      code: 'c',
      code_verifier: 'v',
      redirect_uri: 'https://app/cb',
    })
    await refreshTokens(config, 'r', fetcher)
    expect(Object.fromEntries(bodyOf(fetcher, 1))).toEqual({
      client_id: 'app',
      grant_type: 'refresh_token',
      refresh_token: 'r',
    })
  })

  it('tells a refused request from one that may pass', async () => {
    const answer = (response: () => Promise<Response>) =>
      refreshTokens(config, 'r', response as unknown as typeof fetch).catch(
        (e) => e,
      )
    const refused = await answer(async () =>
      Response.json(
        { error_description: 'Token is not active' },
        { status: 400 },
      ),
    )
    expect(refused).toBeInstanceOf(TokenError)
    expect(refused).toMatchObject({
      refused: true,
      code: 'refused',
      detail: 'Token is not active',
    })
    expect(
      await answer(async () => Response.json({}, { status: 503 })),
    ).toMatchObject({ refused: false })
    expect(
      await answer(async () => {
        throw new TypeError('network down')
      }),
    ).toMatchObject({ refused: false })
  })

  it.each([
    ['without a subject', jwt({ sub: undefined })],
    ['with an empty subject', jwt({ sub: '' })],
    ['that is not a JWT', 'opaque'],
  ])('refuses an access token %s', async (_label, accessToken) => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({ access_token: accessToken, expires_in: 300 }),
    )
    const request = { code: 'c', verifier: 'v', redirectUri: 'https://app/cb' }
    for (const attempt of [
      exchangeCode(config, request, fetcher),
      refreshTokens(config, 'r', fetcher),
    ]) {
      await expect(attempt).rejects.toMatchObject({
        name: 'TokenError',
        refused: true,
      })
    }
  })
})
